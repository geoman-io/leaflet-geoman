import * as L from 'leaflet';
import { PM } from '../PM';
import type { EditOptions } from './L.PM.Edit';

// Shit's getting complicated in here with Multipolygon Support. So here's a quick note about it:
// Multipolygons with holes means lots of nested, multidimensional arrays.
// In order to find a value inside such an array you need a path to adress it directly.
// Example: var arr = [[['a', 'b'], ['c']]];
// The indexPath to 'b' is [0, 0, 1]. The indexPath to 'c' is [0, 1, 0].
// So I can get 'b' with: arr[0][0][1].
// Got it? Now you know what is meant when you read "indexPath" around here. Have fun 👍

/**
 * Extended map with PM
 */
type ExtendedMap = L.Map & {
  pm: {
    globalOptions: {
      panes?: {
        layerPane?: string;
        vertexPane?: string;
        markerPane?: string;
      };
    };
    removeLayer: (e: { target: L.Layer }) => void;
  };
};

/**
 * Extended marker with middle marker references
 */
type ExtendedMarker = L.Marker & {
  _pmTempLayer?: boolean;
  leftM?: ExtendedMarker;
  rightM?: ExtendedMarker;
  _middleMarkerPrev?: ExtendedMarker;
  _middleMarkerNext?: ExtendedMarker;
  _dragging?: boolean;
  _cancelDragEventChain?: L.LatLng | null;
  _latlng: L.LatLng;
  update(): void;
};

/**
 * Extended polyline layer with PM properties
 */
type ExtendedPolyline = L.Polyline & {
  _map: ExtendedMap;
  _path?: HTMLElement;
  _renderer?: {
    _container: HTMLElement;
  };
  _latlngs: L.LatLng[] | L.LatLng[][];
  options: L.PolylineOptions;
};

/**
 * Extended feature group
 */
type ExtendedFeatureGroup = L.FeatureGroup & {
  _pmTempLayer?: boolean;
};

/**
 * Marker array type (can be nested for multipolygons)
 */
type MarkerArray = (ExtendedMarker | MarkerArray)[];
type LatLngArray = (L.LatLng | LatLngArray)[];

/**
 * Line edit options
 */
interface LineEditOptions extends EditOptions {
  rotate?: boolean;
  hideMiddleMarkers?: boolean;
}

import kinks from '@turf/kinks';
import lineIntersect from '@turf/line-intersect';
import get from 'lodash/get';
import Edit from './L.PM.Edit';
import { applyMixins, defineOptions } from '../helpers/classes';
import type { MixinMembers } from '../helpers/classes';
import {
  copyLatLngs,
  hasValues,
  removeEmptyCoordRings,
  toPointerEventName,
} from '../helpers';

import MarkerLimits, { addMarkerFilter } from '../Mixins/MarkerLimits';
import type { UnstableMarkerFilter } from '../Mixins/MarkerLimits';

// Shit's getting complicated in here with Multipolygon Support. So here's a quick note about it:
// Multipolygons with holes means lots of nested, multidimensional arrays.
// In order to find a value inside such an array you need a path to adress it directly.
// Example: var arr = [[['a', 'b'], ['c']]];
// The indexPath to 'b' is [0, 0, 1]. The indexPath to 'c' is [0, 1, 0].
// So I can get 'b' with: arr[0][0][1].
// Got it? Now you know what is meant when you read "indexPath" around here. Have fun 👍

class EditLine extends Edit {
  /**
   * Adds a filter that narrows the vertex markers every line and polygon
   * editor shows, run inside each limit pass after `limitMarkersToCount`.
   * Free binds no triggers for it: call `pm.applyLimitFilters({ latlng })`
   * to refresh, such as on a click or `moveend`. A Rectangle keeps its four
   * corners and isn't filtered; there the call does nothing. For @geoman-io
   * packages, without a semver guarantee.
   */
  static unstable_addMarkerFilter(filter: UnstableMarkerFilter) {
    addMarkerFilter(filter);
  }
  declare _layer: ExtendedPolyline;
  declare _map: ExtendedMap;
  declare _enabled: boolean;
  declare _markerGroup: ExtendedFeatureGroup;
  declare _markers: MarkerArray;
  declare _layerEdited?: boolean;
  declare _dragging?: boolean;
  declare _disableAfterDrag?: boolean;
  declare _coordsBeforeEdit?: L.LatLng[] | L.LatLng[][] | L.LatLng[][][] | null;
  declare _markerAllowedToDrag?: boolean | null;
  declare cachedColor?: string;
  declare isRed?: boolean;
  declare options: LineEditOptions;

  constructor(layer: L.Polyline | L.Polygon) {
    super(layer);
    this._layer = layer as typeof this._layer;
    this._enabled = false;
  }
  enable(options?: Partial<LineEditOptions>) {
    if (options) {
      this.setOptions(options);
    }

    this._map = this._layer._map as typeof this._map;

    // cancel when map isn't available, this happens when the polygon is removed before this fires
    if (!this._map) {
      return;
    }

    // layer is not allowed to edit
    if (!this.options.allowEditing) {
      this.disable();
      return;
    }

    if (this.enabled()) {
      // if it was already enabled, disable first
      // we don't block enabling again because new options might be passed
      this.disable();
    }

    // change state
    this._enabled = true;

    // init markers
    this._initMarkers();

    this.applyOptions();

    // if shape gets removed from map, disable edit mode
    this._layer.on('remove', this.disable, this);

    // resets a removal that self-intersects or a validator vetoes
    this._layer.on(
      'pm:vertexremoved',
      this._handleSelfIntersectionOnVertexRemoval,
      this
    );

    if (!this.options.allowSelfIntersection) {
      if (this._layer.options.color !== '#f00000ff') {
        this.cachedColor = this._layer.options.color;
        this.isRed = false;
      } else {
        this.isRed = true;
      }
      this._handleLayerStyle();
    } else {
      this.cachedColor = undefined;
    }
    this._fireEnable();
  }
  disable() {
    // if it's not enabled, it doesn't need to be disabled
    if (!this.enabled()) {
      return;
    }

    // prevent disabling if polygon is being dragged; disable when the drag ends
    if (this._dragging) {
      this._disableAfterDrag = true;
      return;
    }
    this._endMarkerDrags(this._markerGroup);
    this._enabled = false;
    this._markerGroup.clearLayers();
    this._markerGroup.removeFrom(this._map);
    this._removeRotateHandle();

    // remove listener
    this._layer.off('remove', this.disable, this);

    this._layer.off(
      'pm:vertexremoved',
      this._handleSelfIntersectionOnVertexRemoval,
      this
    );

    // remove draggable class
    const el = this._layer._path
      ? this._layer._path
      : this._layer._renderer._container;
    el.classList.remove('leaflet-pm-draggable');

    if (this._layerEdited) {
      this._fireUpdate();
    }
    this._layerEdited = false;
    this._fireDisable();
  }
  enabled() {
    return this._enabled;
  }
  toggleEdit(options?: Partial<LineEditOptions>) {
    if (!this.enabled()) {
      this.enable(options);
    } else {
      this.disable();
    }
    return this.enabled();
  }
  _hideEditHelpers() {
    this._markerGroup?.removeFrom(this._map);
  }
  _refreshEditHelpers() {
    this._initMarkers();
    this.applyOptions();
  }
  applyOptions() {
    if (this.options.snappable) {
      this._initSnappableMarkers();
    } else {
      this._disableSnapping();
      // the markers stay, with the snapping _initSnappableMarkers bound
      this._unassignEvents(this._markers);
    }
  }
  _initMarkers() {
    const map = this._map;
    const coords = this._layer.getLatLngs();

    // cleanup old ones first
    if (this._markerGroup) {
      this._endMarkerDrags(this._markerGroup);
      this._markerGroup.removeFrom(map);
      this._markerGroup.clearLayers();
    }

    // add markerGroup to map, markerGroup includes regular and middle markers
    this._markerGroup = new L.FeatureGroup();
    this._markerGroup._pmTempLayer = true;

    if (this.options.rotate) {
      this._initRotateHandle();
      map.addLayer(this._markerGroup);
      return;
    }

    // handle coord-rings (outer, inner, etc)
    const handleRing = (coordsArr: LatLngArray): MarkerArray => {
      // if there is another coords ring, go a level deep and do this again
      if (Array.isArray(coordsArr[0])) {
        return (coordsArr as LatLngArray[]).map(handleRing, this);
      }

      // the marker array, it includes only the markers of vertexes (no middle markers)
      const ringArr = (coordsArr as L.LatLng[]).map(this._createMarker, this);

      if (this.options.hideMiddleMarkers !== true) {
        // create small markers in the middle of the regular markers
        (coordsArr as L.LatLng[]).map((v: L.LatLng, k: number) => {
          // find the next index fist
          const nextIndex = this.isPolygon()
            ? (k + 1) % coordsArr.length
            : k + 1;
          // create the marker
          return this._createMiddleMarker(ringArr[k], ringArr[nextIndex]);
        });
      }

      return ringArr;
    };

    // create markers
    this._markers = handleRing(coords);

    // handle possible limitation: maximum number of markers
    this.filterMarkerGroup();

    // add markerGroup to map
    map.addLayer(this._markerGroup);
  }

  // creates initial markers for coordinates
  _createMarker(latlng: L.LatLng): ExtendedMarker {
    const marker = new L.Marker(latlng, {
      draggable: true,
      icon: new L.DivIcon({ className: 'marker-icon' }),
    });
    this._setPane(marker, 'vertexPane');

    marker._pmTempLayer = true;

    marker.on('click', this._onVertexClick, this);
    marker.on('dragstart', this._onMarkerDragStart, this);
    marker.on('move', this._onMarkerDrag, this);
    marker.on('dragend', this._onMarkerDragEnd, this);

    if (
      !this.options.preventMarkerRemoval &&
      typeof this.options.removeVertexOn === 'string'
    ) {
      // A number is truthy. Leaflet `on` then calls `.replace` and throws,
      // and global edit has no catch.
      marker.on(
        toPointerEventName(this.options.removeVertexOn),
        this._removeMarker,
        this
      );
    }

    this._markerGroup.addLayer(marker);

    return marker;
  }

  // creates the middle markes between coordinates
  _createMiddleMarker(
    leftM: ExtendedMarker | undefined,
    rightM: ExtendedMarker | undefined
  ): ExtendedMarker | false {
    // cancel if there are no two markers
    if (!leftM || !rightM) {
      return false;
    }

    const latlng = PM.Utils.calcMiddleLatLng(
      this._map,
      leftM.getLatLng(),
      rightM.getLatLng()
    );

    const middleMarker = this._createMarker(latlng);
    const middleIcon = new L.DivIcon({
      className: 'marker-icon marker-icon-middle',
    });
    middleMarker.setIcon(middleIcon);
    middleMarker.leftM = leftM;
    middleMarker.rightM = rightM;

    // save reference to this middle markers on the neighboor regular markers
    leftM._middleMarkerNext = middleMarker;
    rightM._middleMarkerPrev = middleMarker;

    if (typeof this.options.addVertexOn === 'string') {
      middleMarker.on(
        toPointerEventName(this.options.addVertexOn),
        this._onMiddleMarkerClick,
        this
      );
    }
    middleMarker.on('movestart', this._onMiddleMarkerMoveStart, this);

    return middleMarker;
  }
  _onMiddleMarkerClick(e: L.LeafletEvent & { target: ExtendedMarker }) {
    const middleMarker = e.target;

    if (!this._vertexValidation('add', e)) {
      return;
    }
    // TODO: move the next two lines inside _addMarker() as soon as
    // https://github.com/Leaflet/Leaflet/issues/4484
    // is fixed
    const icon = new L.DivIcon({ className: 'marker-icon' });
    middleMarker.setIcon(icon);
    this._addMarker(middleMarker, middleMarker.leftM!, middleMarker.rightM!);
  }
  _onMiddleMarkerMoveStart(e: L.LeafletEvent & { target: ExtendedMarker }) {
    const middleMarker = e.target;
    middleMarker.on('moveend', this._onMiddleMarkerMoveEnd, this);
    if (!this._vertexValidation('add', e)) {
      middleMarker.on('move', this._onMiddleMarkerMovePrevent, this);
      return;
    }

    middleMarker._dragging = true;
    // TODO: This is a workaround. Remove the moveend listener and
    // callback as soon as this is fixed:
    // https://github.com/Leaflet/Leaflet/issues/4484
    this._addMarker(middleMarker, middleMarker.leftM!, middleMarker.rightM!);
  }
  _onMiddleMarkerMovePrevent(e: L.LeafletEvent & { target: ExtendedMarker }) {
    const middleMarker = e.target;
    this._vertexValidationDrag(middleMarker);
  }
  _onMiddleMarkerMoveEnd(e: L.LeafletEvent & { target: ExtendedMarker }) {
    const middleMarker = e.target;
    middleMarker.off('move', this._onMiddleMarkerMovePrevent, this);
    middleMarker.off('moveend', this._onMiddleMarkerMoveEnd, this);
    if (!this._vertexValidationDragEnd(middleMarker)) {
      return;
    }
    const icon = new L.DivIcon({ className: 'marker-icon' });
    middleMarker.setIcon(icon);
    // timeout is needed else this._onVertexClick fires the event because it is called after deleting the flag
    setTimeout(() => {
      delete middleMarker._dragging;
    }, 100);
  }
  // adds a new marker from a middlemarker
  _addMarker(
    newM: ExtendedMarker,
    leftM: ExtendedMarker,
    rightM: ExtendedMarker
  ) {
    // first, make this middlemarker a regular marker
    newM.off('movestart', this._onMiddleMarkerMoveStart, this);
    if (typeof this.options.addVertexOn === 'string') {
      newM.off(
        toPointerEventName(this.options.addVertexOn),
        this._onMiddleMarkerClick,
        this
      );
    }
    // now, create the polygon coordinate point for that marker
    // and push into marker array
    // and associate polygon coordinate with marker coordinate
    const latlng = newM.getLatLng();
    const coords = this._layer._latlngs;

    // remove linked markers
    delete newM.leftM;
    delete newM.rightM;

    // the index path to the marker inside the multidimensional marker array
    const { indexPath, index, parentPath } = PM.Utils.findDeepMarkerIndex(
      this._markers,
      leftM
    ) as Required<ReturnType<typeof PM.Utils.findDeepMarkerIndex>>;

    // define the coordsRing that is edited
    const coordsRing: L.LatLng[] = (
      indexPath.length > 1 ? get(coords, parentPath) : coords
    ) as L.LatLng[];

    // define the markers array that is edited
    const markerArr: ExtendedMarker[] = (
      indexPath.length > 1 ? get(this._markers, parentPath) : this._markers
    ) as ExtendedMarker[];

    // add coordinate to coordinate array
    coordsRing.splice(index + 1, 0, latlng);

    // add marker to marker array
    markerArr.splice(index + 1, 0, newM);

    // set new latlngs to update polygon
    this._layer.setLatLngs(coords);

    // create the new middlemarkers
    if (this.options.hideMiddleMarkers !== true) {
      this._createMiddleMarker(leftM, newM);
      this._createMiddleMarker(newM, rightM);
    }

    // fire edit event
    this._fireEdit();
    this._layerEdited = true;
    this._syncInteractions('edit');
    this._fireChange(this._layer.getLatLngs(), 'Edit');

    this._fireVertexAdded(
      newM,
      (
        PM.Utils.findDeepMarkerIndex(this._markers, newM) as Required<
          ReturnType<typeof PM.Utils.findDeepMarkerIndex>
        >
      ).indexPath,
      latlng
    );

    if (this.options.snappable) {
      this._initSnappableMarkers();
    }
  }
  /**
   * Inserts a vertex at `indexPath`, the path it will have (`[0, 3]` puts it
   * before ring 0's vertex 3), and fires what a middle-marker insert fires:
   * `pm:edit`, `pm:change` and `pm:vertexadded`. Rebuilds the vertex and
   * middle markers. Runs no validator or `addVertexValidation`, and does not
   * check `allowSelfIntersection`, so it can leave a self-intersecting ring
   * with no `pm:intersect` and no revert. Call it outside a vertex drag. Throws a RangeError when the path is no vertex
   * position, or when the vertex would close a polygon ring (it equals the
   * ring vertex it would sit next to across the ring's start), since Leaflet
   * drops a closing duplicate. Returns the new vertex marker, or undefined
   * when edit is off, rotate mode is on, or the layer is a Rectangle, and
   * then changes nothing. For @geoman-io packages, without a semver
   * guarantee.
   */
  unstable_insertVertex(indexPath: number[], latlng: L.LatLng) {
    // rotate mode shows no vertex markers, and a Rectangle keeps 4 corners
    if (!this.enabled() || this.options.rotate || this._shape === 'Rectangle') {
      return undefined;
    }
    const coords = this._layer.getLatLngs();
    const parentPath = indexPath.slice(0, -1);
    const index = indexPath[indexPath.length - 1];
    const ring = (
      parentPath.length ? get(coords, parentPath) : coords
    ) as unknown;
    if (
      !Array.isArray(ring) ||
      Array.isArray(ring[0]) ||
      !Number.isInteger(index) ||
      index < 0 ||
      index > ring.length
    ) {
      throw new RangeError(`No vertex position at [${indexPath}]`);
    }
    // a copy, so the layer never shares the caller's LatLng
    const vertex = new L.LatLng(latlng.lat, latlng.lng, latlng.alt);
    const flat = ring as L.LatLng[];
    if (
      this.isPolygon() &&
      ((index === flat.length && vertex.equals(flat[0])) ||
        (index === 0 &&
          flat.length > 0 &&
          vertex.equals(flat[flat.length - 1])))
    ) {
      // Leaflet would drop it as the ring's closing duplicate
      throw new RangeError(`Vertex at [${indexPath}] would close the ring`);
    }
    flat.splice(index, 0, vertex);
    this._layer.setLatLngs(coords);
    this._initMarkers();
    if (this.options.snappable) {
      this._initSnappableMarkers();
    }
    const marker = get(this._markers, indexPath) as ExtendedMarker;

    this._fireEdit();
    this._layerEdited = true;
    this._syncInteractions('edit');
    this._fireChange(this._layer.getLatLngs(), 'Edit');
    this._fireVertexAdded(marker, indexPath, vertex);
    return marker;
  }

  hasSelfIntersection() {
    // check for self intersection of the layer and return true/false
    const selfIntersection = kinks(this._layer.toGeoJSON(15));
    return selfIntersection.features.length > 0;
  }

  // Edits are snapshotted to reset them on a self-intersection or a veto
  _resetsEdits() {
    return (
      !this.options.allowSelfIntersection ||
      this._map.pm.unstable_validators.length > 0
    );
  }
  // A validator vetoed the edit just made; only checked with a snapshot
  _vetoed(action: 'edit:vertexmove' | 'edit:vertexremove') {
    return (
      !!this._coordsBeforeEdit &&
      !this._map.pm._isValidChange({
        action,
        shape: this._shape!,
        layer: this._layer,
      })
    );
  }
  _handleSelfIntersectionOnVertexRemoval(e: L.LeafletEvent) {
    // check for selfintersection again (mainly to reset the style)
    const selfIntersection =
      !this.options.allowSelfIntersection && this._handleLayerStyle(true);
    const vetoed = !selfIntersection && this._vetoed('edit:vertexremove');

    if (selfIntersection || vetoed) {
      // reset coordinates
      this._layer.setLatLngs(this._coordsBeforeEdit!);
      this._coordsBeforeEdit = null;

      // re-enable markers for the new coords
      this._initMarkers();
      if (this.options.snappable) {
        this._initSnappableMarkers();
      }
    }
    // A reset removal fires pm:layerreset, like a reset move. markerEvent is
    // pm:vertexremoved (its `marker` is the removed one), not a marker's
    // dragend as on the move path.
    if (selfIntersection || vetoed) {
      this._fireLayerReset(e, (e as { indexPath?: number[] }).indexPath);
    }
  }

  _handleLayerStyle(flash?: boolean) {
    const layer = this._layer;

    let selfIntersection: boolean;
    let intersection: ReturnType<typeof kinks> | undefined;
    if (this.options.allowSelfIntersection) {
      selfIntersection = false;
    } else {
      intersection = kinks(this._layer.toGeoJSON(15));
      selfIntersection = intersection.features.length > 0;
    }

    if (selfIntersection) {
      if (
        !this.options.allowSelfIntersection &&
        this.options.allowSelfIntersectionEdit
      ) {
        this._updateDisabledMarkerStyle(this._markers, true);
      }

      if (this.isRed) {
        return selfIntersection;
      }

      // if it does self-intersect, mark or flash it red
      if (flash) {
        this._flashLayer();
      } else {
        layer.setStyle({ color: '#f00000ff' });
        this.isRed = true;
      }

      // fire intersect event
      this._fireIntersect(intersection!);
    } else {
      // if not, reset the style to the default color
      layer.setStyle({ color: this.cachedColor });
      this.isRed = false;
      if (
        !this.options.allowSelfIntersection &&
        this.options.allowSelfIntersectionEdit
      ) {
        this._updateDisabledMarkerStyle(this._markers, false);
      }
    }
    return selfIntersection;
  }
  _flashLayer() {
    if (!this.cachedColor) {
      this.cachedColor = this._layer.options.color;
    }

    this._layer.setStyle({ color: '#f00000ff' });
    this.isRed = true;

    window.setTimeout(() => {
      this._layer.setStyle({ color: this.cachedColor });
      this.isRed = false;
    }, 200);
  }
  _updateDisabledMarkerStyle(markers: MarkerArray, disabled: boolean) {
    markers.forEach((marker: ExtendedMarker | MarkerArray) => {
      if (Array.isArray(marker)) {
        this._updateDisabledMarkerStyle(marker, disabled);
      } else if (marker._icon) {
        if (disabled && !this._checkMarkerAllowedToDrag(marker)) {
          marker._icon.classList.add('vertexmarker-disabled');
        } else {
          marker._icon.classList.remove('vertexmarker-disabled');
        }
      }
    });
  }
  _removeMarker(e: L.LeafletEvent & { target: ExtendedMarker }) {
    // the marker that should be removed
    const marker = e.target;

    if (!this._vertexValidation('remove', e)) {
      return;
    }

    // coords of the layer
    let coords = this._layer.getLatLngs();

    // the index path to the marker inside the multidimensional marker array
    const { indexPath, index, parentPath } = PM.Utils.findDeepMarkerIndex(
      this._markers,
      marker
    ) as Required<ReturnType<typeof PM.Utils.findDeepMarkerIndex>>;

    // only continue if this is NOT a middle marker (those can't be deleted)
    if (!indexPath) {
      return;
    }

    // define the coordsRing that is edited
    const coordsRing: L.LatLng[] = (
      indexPath.length > 1 ? get(coords, parentPath) : coords
    ) as L.LatLng[];

    // define the markers array that is edited
    let markerArr: ExtendedMarker[] = (
      indexPath.length > 1 ? get(this._markers, parentPath) : this._markers
    ) as ExtendedMarker[];

    // define whether marker is part of hole
    const isHole =
      parentPath[parentPath.length - 1] > 0 && this._layer instanceof L.Polygon;

    // prevent removal of the layer if the vertex count is below minimum when not a hole
    if (!this.options.removeLayerBelowMinVertexCount && !isHole) {
      // if on a line only 2 vertices left or on a polygon 3 vertices left, don't allow to delete
      if (
        coordsRing.length <= 2 ||
        (this.isPolygon() && coordsRing.length <= 3)
      ) {
        this._flashLayer();
        return;
      }
    }

    // if self intersection isn't allowed or a validator may veto, save the
    // coords before the removal in case we need to reset the layer
    this._coordsBeforeEdit = this._resetsEdits()
      ? copyLatLngs(this._layer, this._layer.getLatLngs())
      : null;

    // remove coordinate
    coordsRing.splice(index, 1);

    // set new latlngs to the polygon
    this._layer.setLatLngs(coords);

    // if a polygon has less than 3 vertices, remove all of them. We will remove only one here, the if-clause after that will handle the rest
    if (this.isPolygon() && coordsRing.length <= 2) {
      coordsRing.splice(0, coordsRing.length);
    }

    let layerRemoved = false;
    // if the ring of the line has no coordinates left, remove the last coord too
    if (coordsRing.length <= 1) {
      coordsRing.splice(0, coordsRing.length);

      // Clean up MultiPolygon
      if (parentPath.length > 1 && indexPath.length > 1) {
        coords = removeEmptyCoordRings(coords);
      }

      // set new coords
      this._layer.setLatLngs(coords);

      // re-enable editing so unnecessary markers are removed
      this._initMarkers();
      if (this.options.snappable) {
        this._initSnappableMarkers();
      }
      layerRemoved = true;
    }

    // if no coords are left, remove the layer
    if (!hasValues(coords)) {
      this._layer.remove();
    }

    // remove all empty coord-rings
    coords = removeEmptyCoordRings(coords);
    this._layer.setLatLngs(coords);
    // remove empty marker arrays
    this._markers = removeEmptyCoordRings(this._markers);

    // No need to calculate the middle marker when the layer was removed
    if (!layerRemoved) {
      // get new markerArr because we cleaned up coords and markers array
      markerArr = (
        indexPath.length > 1 ? get(this._markers, parentPath) : this._markers
      ) as ExtendedMarker[];

      // now handle the middle markers
      // remove the marker and the middlemarkers next to it from the map
      if (marker._middleMarkerPrev) {
        this._markerGroup.removeLayer(marker._middleMarkerPrev);
        this._removeFromCache(marker._middleMarkerPrev);
      }
      if (marker._middleMarkerNext) {
        this._markerGroup.removeLayer(marker._middleMarkerNext);
        this._removeFromCache(marker._middleMarkerNext);
      }

      // remove the marker from the map
      this._markerGroup.removeLayer(marker);
      this._removeFromCache(marker);

      if (markerArr) {
        let rightMarkerIndex: number | undefined;
        let leftMarkerIndex: number | undefined;

        if (this.isPolygon()) {
          // find neighbor marker-indexes
          rightMarkerIndex = (index + 1) % markerArr.length;
          leftMarkerIndex = (index + (markerArr.length - 1)) % markerArr.length;
        } else {
          // find neighbor marker-indexes
          leftMarkerIndex = index - 1 < 0 ? undefined : index - 1;
          rightMarkerIndex =
            index + 1 >= markerArr.length ? undefined : index + 1;
        }

        // don't create middlemarkers if there is only one marker left
        if (rightMarkerIndex !== leftMarkerIndex) {
          const leftM = markerArr[leftMarkerIndex!];
          const rightM = markerArr[rightMarkerIndex!];
          if (this.options.hideMiddleMarkers !== true) {
            this._createMiddleMarker(leftM, rightM);
          }
        }

        // remove the marker from the markers array
        markerArr.splice(index, 1);
      }
    }

    // fire edit event
    this._fireEdit();
    this._layerEdited = true;
    this._syncInteractions('edit');

    // fire vertex removal event
    // TODO: maybe fire latlng as well?
    this._fireVertexRemoved(marker, indexPath);
    this._fireChange(this._layer.getLatLngs(), 'Edit');
    // the pm:vertexremoved listener has reset or kept the removal by now
    this._coordsBeforeEdit = null;
  }
  updatePolygonCoordsFromMarkerDrag(marker: ExtendedMarker) {
    // update polygon coords
    const coords = this._layer.getLatLngs();

    // get marker latlng
    const latlng = marker.getLatLng();

    // get indexPath of Marker
    const { indexPath, index, parentPath } = PM.Utils.findDeepMarkerIndex(
      this._markers,
      marker
    ) as Required<ReturnType<typeof PM.Utils.findDeepMarkerIndex>>;

    // update coord
    const parent: L.LatLng[] = (
      indexPath.length > 1 ? get(coords, parentPath) : coords
    ) as L.LatLng[];
    // `setLatLngs` can shorten the ring while edit markers are still up.
    // Dragging a leftover vertex then reads `alt` on a missing coordinate.
    if (!parent?.[index]) {
      return;
    }
    // Can be removed after https://github.com/Leaflet/Leaflet/issues/9689 is fixed
    latlng.alt = parent[index].alt;
    parent.splice(index, 1, latlng);

    // set new coords on layer
    this._layer.setLatLngs(coords);
  }

  _getNeighborMarkers(marker: ExtendedMarker) {
    const { indexPath, index, parentPath } = PM.Utils.findDeepMarkerIndex(
      this._markers,
      marker
    ) as Required<ReturnType<typeof PM.Utils.findDeepMarkerIndex>>;

    // the markers neighbors
    const markerArr: ExtendedMarker[] = (
      indexPath.length > 1 ? get(this._markers, parentPath) : this._markers
    ) as ExtendedMarker[];

    // find the indizes of next and previous markers
    const nextMarkerIndex = (index + 1) % markerArr.length;
    const prevMarkerIndex = (index + (markerArr.length - 1)) % markerArr.length;

    // get prev and next marker
    const prevMarker = markerArr[prevMarkerIndex];
    const nextMarker = markerArr[nextMarkerIndex];

    return { prevMarker, nextMarker };
  }
  _checkMarkerAllowedToDrag(marker: ExtendedMarker) {
    const { prevMarker, nextMarker } = this._getNeighborMarkers(marker);

    const prevLine = new L.Polyline([
      prevMarker.getLatLng(),
      marker.getLatLng(),
    ]);
    const nextLine = new L.Polyline([
      marker.getLatLng(),
      nextMarker.getLatLng(),
    ]);

    const prevLineIntersection = lineIntersect(
      this._layer.toGeoJSON(15),
      prevLine.toGeoJSON(15)
    );

    // Filter out intersections that are the markers themselves
    const prevLineIntersectionLen = prevLineIntersection.features.filter(
      (f) => {
        const coords = f.geometry.coordinates;
        const latlng = new L.LatLng(coords[1], coords[0]);
        return (
          !latlng.equals(prevMarker.getLatLng()) &&
          !latlng.equals(marker.getLatLng())
        );
      }
    ).length;

    const nextLineIntersection = lineIntersect(
      this._layer.toGeoJSON(15),
      nextLine.toGeoJSON(15)
    );

    // Filter out intersections that are the markers themselves
    const nextLineIntersectionLen = nextLineIntersection.features.filter(
      (f) => {
        const coords = f.geometry.coordinates;
        const latlng = new L.LatLng(coords[1], coords[0]);
        return (
          !latlng.equals(nextMarker.getLatLng()) &&
          !latlng.equals(marker.getLatLng())
        );
      }
    ).length;

    if (prevLineIntersectionLen < 1 && nextLineIntersectionLen < 1) {
      return false;
    }
    return true;
  }
  _onMarkerDragStart(e: L.LeafletEvent & { target: ExtendedMarker }) {
    const marker = e.target;
    this._preventRenderingMarkers(true);

    // When intersection is true while calling enable(), the cachedColor is already set
    if (!this.cachedColor) {
      this.cachedColor = this._layer.options.color;
    }

    if (!this._vertexValidation('move', e)) {
      return;
    }

    const { indexPath } = PM.Utils.findDeepMarkerIndex(
      this._markers,
      marker
    ) as Required<ReturnType<typeof PM.Utils.findDeepMarkerIndex>>;

    this._fireMarkerDragStart(e, indexPath);

    // if self intersection isn't allowed or a validator may veto, save the
    // coords upon dragstart in case we need to reset the layer
    // (and drop an older one, which a later veto must not restore)
    this._coordsBeforeEdit = this._resetsEdits()
      ? copyLatLngs(this._layer, this._layer.getLatLngs())
      : null;

    if (
      !this.options.allowSelfIntersection &&
      this.options.allowSelfIntersectionEdit &&
      this.hasSelfIntersection()
    ) {
      this._markerAllowedToDrag = this._checkMarkerAllowedToDrag(marker);
    } else {
      this._markerAllowedToDrag = null;
    }
  }
  _onMarkerDrag(e: L.LeafletEvent & { target: ExtendedMarker }) {
    // dragged marker
    const marker = e.target;

    if (!this._vertexValidationDrag(marker)) {
      return;
    }

    const { indexPath, index, parentPath } = PM.Utils.findDeepMarkerIndex(
      this._markers,
      marker
    ) as Required<ReturnType<typeof PM.Utils.findDeepMarkerIndex>>;

    // only continue if this is NOT a middle marker
    if (!indexPath) {
      return;
    }

    if (
      !this.options.allowSelfIntersection &&
      this.options.allowSelfIntersectionEdit &&
      this.hasSelfIntersection() &&
      this._markerAllowedToDrag === false
    ) {
      // The rebuild below drops the dragged marker, so end its drag here as
      // _onMarkerDragEnd would. Since Leaflet 2.0.0-beta.6 a marker removed
      // during its drag fires dragend (before, it did not), so unbind
      // _onMarkerDragEnd: the drag ends once. This runs on the first move,
      // before the marker's drag → _handleSnapping, so unbinding that leaves
      // no snap state to clean up.
      this._unassignEvents([marker]);
      marker.off('dragend', this._onMarkerDragEnd, this);
      this._preventRenderingMarkers(false);
      this._fireMarkerDragEnd(e, indexPath, true);

      this._layer.setLatLngs(this._coordsBeforeEdit!);
      this._coordsBeforeEdit = null;
      // the drag is over; the next dragstart sets this again
      this._markerAllowedToDrag = null;
      // re-enable markers for the new coords
      this._initMarkers();
      if (this.options.snappable) {
        this._initSnappableMarkers();
      }
      // check for selfintersection again (mainly to reset the style)
      this._handleLayerStyle();
      this._fireLayerReset(e, indexPath);
      return;
    }

    this.updatePolygonCoordsFromMarkerDrag(marker);

    // the dragged markers neighbors
    const markerArr: ExtendedMarker[] = (
      indexPath.length > 1 ? get(this._markers, parentPath) : this._markers
    ) as ExtendedMarker[];

    // find the indizes of next and previous markers
    const nextMarkerIndex = (index + 1) % markerArr.length;
    const prevMarkerIndex = (index + (markerArr.length - 1)) % markerArr.length;

    // update middle markers on the left and right
    // be aware that "next" and "prev" might be interchanged, depending on the geojson array
    const markerLatLng = marker.getLatLng();

    // get latlng of prev and next marker
    const prevMarkerLatLng = markerArr[prevMarkerIndex].getLatLng();
    const nextMarkerLatLng = markerArr[nextMarkerIndex].getLatLng();

    if (marker._middleMarkerNext) {
      const middleMarkerNextLatLng = PM.Utils.calcMiddleLatLng(
        this._map,
        markerLatLng,
        nextMarkerLatLng
      );
      marker._middleMarkerNext.setLatLng(middleMarkerNextLatLng);
    }

    if (marker._middleMarkerPrev) {
      const middleMarkerPrevLatLng = PM.Utils.calcMiddleLatLng(
        this._map,
        markerLatLng,
        prevMarkerLatLng
      );
      marker._middleMarkerPrev.setLatLng(middleMarkerPrevLatLng);
    }

    // if self intersection is not allowed, handle it
    if (!this.options.allowSelfIntersection) {
      this._handleLayerStyle();
    }
    this._fireMarkerDrag(e, indexPath);
    this._fireChange(this._layer.getLatLngs(), 'Edit');
  }
  _onMarkerDragEnd(e: L.LeafletEvent & { target: ExtendedMarker }) {
    const marker = e.target;
    this._preventRenderingMarkers(false);

    if (!this._vertexValidationDragEnd(marker)) {
      return;
    }

    const { indexPath } = PM.Utils.findDeepMarkerIndex(
      this._markers,
      marker
    ) as Required<ReturnType<typeof PM.Utils.findDeepMarkerIndex>>;

    // if self intersection is not allowed but this edit caused a self intersection,
    // reset and cancel; do not fire events
    let intersection =
      !this.options.allowSelfIntersection && this.hasSelfIntersection();
    if (
      intersection &&
      this.options.allowSelfIntersectionEdit &&
      this._markerAllowedToDrag
    ) {
      intersection = false;
    }

    const intersectionReset =
      (!this.options.allowSelfIntersection && intersection) ||
      this._vetoed('edit:vertexmove');

    this._fireMarkerDragEnd(e, indexPath, intersectionReset);

    if (intersectionReset) {
      // reset coordinates
      this._layer.setLatLngs(this._coordsBeforeEdit!);
      this._coordsBeforeEdit = null;

      // re-enable markers for the new coords
      this._initMarkers();

      if (this.options.snappable) {
        this._initSnappableMarkers();
      }

      // check for selfintersection again (mainly to reset the style)
      if (!this.options.allowSelfIntersection) {
        this._handleLayerStyle();
      }

      this._fireLayerReset(e, indexPath);
      return;
    }
    // the move is kept, so its snapshot isn't needed any more
    this._coordsBeforeEdit = null;
    if (
      !this.options.allowSelfIntersection &&
      this.options.allowSelfIntersectionEdit
    ) {
      this._handleLayerStyle();
    }
    // fire edit event
    this._fireEdit();
    this._layerEdited = true;
    this._syncInteractions('edit');
    this._fireChange(this._layer.getLatLngs(), 'Edit');
  }
  _onVertexClick(e: L.LeafletEvent & { target: ExtendedMarker }) {
    const vertex = e.target;
    if (vertex._dragging) {
      return;
    }

    const { indexPath } = PM.Utils.findDeepMarkerIndex(
      this._markers,
      vertex
    ) as Required<ReturnType<typeof PM.Utils.findDeepMarkerIndex>>;

    this._fireVertexClick(e, indexPath);
  }
}

// The mixin's members, merged into the class's type.
type EditLineMixins = MixinMembers<[typeof MarkerLimits]>;
// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
interface EditLine extends EditLineMixins {}
applyMixins(EditLine, MarkerLimits);
defineOptions(EditLine, {});
EditLine.prototype._shape = 'Line';
Edit.Line = EditLine;

export { EditLine };
export default EditLine;
