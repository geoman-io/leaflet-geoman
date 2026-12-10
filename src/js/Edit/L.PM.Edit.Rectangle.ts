import * as L from 'leaflet';
import { PM } from '../PM';
import type { EditOptions } from './L.PM.Edit';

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
  };
};

/**
 * Extended marker for rectangle corners
 */
type ExtendedMarker = L.Marker & {
  _pmTempLayer?: boolean;
  _origLatLng?: L.LatLng;
  _index?: number;
  _oppositeCornerLatLng?: L.LatLng;
  _snapped?: boolean;
  _latlng: L.LatLng;
  _cancelDragEventChain?: L.LatLng | null;
  update(): void;
};

/**
 * Extended rectangle layer
 */
type ExtendedRectangle = EditPolygon['_layer'] &
  L.Rectangle & {
    _map: ExtendedMap;
    redraw: () => void;
  };

/**
 * Extended feature group
 */
type ExtendedFeatureGroup = L.FeatureGroup & {
  _pmTempLayer?: boolean;
};

// Corner detection based on Leaflet Draw's Edit.Rectangle.js Class:
// https://github.com/Leaflet/Leaflet.draw/blob/master/src/edit/handler/Edit.Rectangle.js
import Edit from './L.PM.Edit';
import EditPolygon from './L.PM.Edit.Polygon';
import { defineOptions } from '../helpers/classes';
import { calcAngle, copyLatLngs, fireError } from '../helpers';

class EditRectangle extends EditPolygon {
  declare _layer: ExtendedRectangle;
  declare _map: ExtendedMap;
  declare _markerGroup: ExtendedFeatureGroup;
  declare _markers: ExtendedMarker[][];
  declare _cornerMarkers: ExtendedMarker[];
  declare _layerEdited?: boolean;
  declare _angle?: number;
  // what _addMarkerEvents bound, for applyOptions to unbind
  declare _boundCornerHandlers?: ReturnType<
    EditRectangle['unstable_cornerDragHandlers']
  >;
  declare options: EditOptions;

  // initializes Rectangle Markers
  _initMarkers() {
    const map = this._map;
    const corners = this._findCorners();

    // cleanup old ones first
    if (this._markerGroup) {
      this._endMarkerDrags(this._markerGroup);
      this._markerGroup.clearLayers();
    }

    // add markerGroup to map, markerGroup includes regular and middle markers
    this._markerGroup = new L.FeatureGroup();
    this._markerGroup._pmTempLayer = true;
    map.addLayer(this._markerGroup);

    // create markers for four corners of rectangle
    this._markers = [];

    // nest set of corner markers in a 2D array so that we can Cut this Rectangle, if needed
    this._markers[0] = corners.map(this._createMarker, this);

    // convenience alias, for better readability
    [this._cornerMarkers] = this._markers;

    // Update the marker latlngs if the rectangle is rotated.
    // An empty ring is `[]` or missing. `forEach` on that throws, and global edit has no catch.
    const ring = this._layer.getLatLngs()[0] as L.LatLng[] | undefined;
    ring?.forEach((latlng: L.LatLng, index: number) => {
      const marker = this._cornerMarkers.find((m) => m._index === index);
      if (marker) {
        marker.setLatLng(latlng);
      }
    });
  }
  applyOptions() {
    // _initSnappableMarkers re-binds _handleSnapping, which puts it behind
    // corner handlers already bound, so a corner would resize the rectangle
    // before it snaps. Unbind the handlers _addMarkerEvents bound (an
    // override may return new ones on each call); it binds them last.
    const bound = this._boundCornerHandlers;
    if (bound) {
      this._markers[0].forEach((marker) => {
        marker.off('dragstart', bound.dragstart, this);
        marker.off('drag', bound.drag, this);
        marker.off('dragend', bound.dragend, this);
      });
    }
    if (this.options.snappable) {
      this._initSnappableMarkers();
    } else {
      this._disableSnapping();
      // the markers stay, with the snapping _initSnappableMarkers bound
      this._unassignEvents(this._markers);
    }
    this._addMarkerEvents();
  }

  // creates initial markers for coordinates
  _createMarker(latlng: L.LatLng, index?: number): ExtendedMarker {
    const marker = new L.Marker(latlng, {
      draggable: true,
      icon: new L.DivIcon({ className: 'marker-icon' }),
    });
    this._setPane(marker, 'vertexPane');

    marker._origLatLng = latlng;
    marker._index = index;
    marker._pmTempLayer = true;

    marker.on('click', this._onVertexClick, this);

    this._markerGroup.addLayer(marker);

    return marker;
  }
  // Add marker events after adding the snapping events to the markers, beacause of the execution order
  /**
   * The drag handlers bound to each corner marker, called with the editor
   * as `this`. A subclass returns its own to replace corner resizing. For
   * @geoman-io packages.
   */
  unstable_cornerDragHandlers(): {
    dragstart: L.LeafletEventHandlerFn;
    drag: L.LeafletEventHandlerFn;
    dragend: L.LeafletEventHandlerFn;
  } {
    return {
      dragstart: this._onMarkerDragStart as L.LeafletEventHandlerFn,
      drag: this._onMarkerDrag as L.LeafletEventHandlerFn,
      dragend: this._onMarkerDragEnd as L.LeafletEventHandlerFn,
    };
  }
  _addMarkerEvents() {
    this._boundCornerHandlers = this.unstable_cornerDragHandlers();
    const { dragstart, drag, dragend } = this._boundCornerHandlers;
    this._markers[0].forEach((marker) => {
      marker.on('dragstart', dragstart, this);
      marker.on('drag', drag, this);
      marker.on('dragend', dragend, this);

      // TODO: Can we remove this? The _removeMarker Event is a empty function
      if (!this.options.preventMarkerRemoval) {
        marker.on('contextmenu', this._removeMarker, this);
      }
    });
  }
  // Empty callback for 'contextmenu' binding set in PM.Edit.Line.js's _createMarker method (AKA, right-click on marker event)
  // (A Rectangle is designed to always remain a "true" rectangle -- if you want it editable, use Polygon Tool instead!!!)
  _removeMarker(): null {
    // The method, it does nothing!!!
    return null;
  }

  _onMarkerDragStart(e: L.LeafletEvent & { target: ExtendedMarker }) {
    if (!this._vertexValidation('move', e)) {
      return;
    }

    // dragged marker
    const draggedMarker = e.target;
    // Store/update a reference to marker in opposite corner
    const corners = this._cornerMarkers;
    draggedMarker._oppositeCornerLatLng = corners
      .find((m) => m._index === (draggedMarker._index! + 2) % 4)!
      .getLatLng();

    // Automatically unsnap all markers on drag start (they'll snap back if close enough to another snappable object)
    // (Without this, it's occasionally possible for a marker to get stuck as 'snapped,' which prevents Rectangle resizing)
    draggedMarker._snapped = false;

    // a validator may veto the drag, which resets to these coords
    this._coordsBeforeEdit = this._map.pm.unstable_validators.length
      ? copyLatLngs(this._layer, this._layer.getLatLngs())
      : null;

    const { indexPath } = PM.Utils.findDeepMarkerIndex(
      this._markers,
      draggedMarker
    ) as Required<ReturnType<typeof PM.Utils.findDeepMarkerIndex>>;

    this._fireMarkerDragStart(e, indexPath);
  }

  _onMarkerDrag(e: L.LeafletEvent & { target: ExtendedMarker }) {
    // dragged marker
    const draggedMarker = e.target;

    if (!this._vertexValidationDrag(draggedMarker)) {
      return;
    }

    // only continue if this is NOT a middle marker (should NEVER be one, but this is just a safety check)
    if (draggedMarker._index === undefined) {
      return;
    }

    this._adjustRectangleForMarkerMove(draggedMarker);

    const { indexPath } = PM.Utils.findDeepMarkerIndex(
      this._markers,
      draggedMarker
    ) as Required<ReturnType<typeof PM.Utils.findDeepMarkerIndex>>;
    this._fireMarkerDrag(e, indexPath);
    this._fireChange(this._layer.getLatLngs(), 'Edit');
  }

  _onMarkerDragEnd(e: L.LeafletEvent & { target: ExtendedMarker }) {
    // dragged marker
    const draggedMarker = e.target;
    if (!this._vertexValidationDragEnd(draggedMarker)) {
      return;
    }

    // Clean-up data attributes
    this._cornerMarkers.forEach((m) => {
      delete m._oppositeCornerLatLng;
    });

    const { indexPath } = PM.Utils.findDeepMarkerIndex(
      this._markers,
      draggedMarker
    ) as Required<ReturnType<typeof PM.Utils.findDeepMarkerIndex>>;
    this._fireMarkerDragEnd(e, indexPath);

    if (this._vetoed('edit:vertexmove')) {
      this._layer.setLatLngs(this._coordsBeforeEdit!);
      this._coordsBeforeEdit = null;
      // applyOptions binds the new corners' drag handlers and snapping
      this._initMarkers();
      this.applyOptions();
      this._fireLayerReset(e, indexPath);
      return;
    }
    // the drag is kept, so its snapshot isn't needed any more
    this._coordsBeforeEdit = null;

    // fire edit event
    this._fireEdit();
    this._syncInteractions('edit');
    this._layerEdited = true;
    this._fireChange(this._layer.getLatLngs(), 'Edit');
  }

  // adjusts the rectangle's size and bounds whenever a marker is moved
  // params: movedMarker -- the Marker object
  _adjustRectangleForMarkerMove(movedMarker: ExtendedMarker) {
    // update moved marker coordinates
    Object.assign(movedMarker._origLatLng!, movedMarker._latlng);

    // update rectangle boundaries, based on moved marker's new LatLng and cached opposite corner's LatLng
    const corners = PM.Utils._getRotatedRectangle(
      movedMarker.getLatLng(),
      movedMarker._oppositeCornerLatLng!,
      this.getAngle(),
      this._map
    );
    this._layer.setLatLngs(corners);

    // Reposition the markers at each corner
    this._adjustAllMarkers(movedMarker);

    // Redraw the shape (to update altered rectangle)
    this._layer.redraw();
  }

  // adjusts the position of all Markers
  // params: markerLatLngs -- an array of exactly LatLng objects
  _adjustAllMarkers(movedMarker: ExtendedMarker) {
    const markerLatLngs = this._layer.getLatLngs()[0] as L.LatLng[];

    if (
      markerLatLngs &&
      markerLatLngs.length !== 4 &&
      markerLatLngs.length > 0
    ) {
      // The layers is currently to small and has not enough latlngs.
      // Leaflet destroys the valid Rectangle by removing the last latlng if the last and first latlng are equal. See: Leaflet#7464 V1.7.1

      // update all possible markers
      markerLatLngs.forEach((latlng: L.LatLng, index: number) => {
        this._cornerMarkers[index].setLatLng(latlng);
      });

      // apply to all markers with no latlng on the layer, the first latlng
      const restMarkers = this._cornerMarkers.slice(markerLatLngs.length);
      restMarkers.forEach((marker) => {
        marker.setLatLng(markerLatLngs[0]);
      });
    } else if (!markerLatLngs || !markerLatLngs.length) {
      fireError(this._map, 'Rectangle', 'The layer has no LatLngs', {
        layer: this._layer,
      });
      console.error('The layer has no LatLngs');
    } else {
      const correctIndex = markerLatLngs.findIndex((latlng: L.LatLng) =>
        movedMarker.getLatLng().equals(latlng)
      );

      if (correctIndex > -1) {
        // keep the correct index order of the markers. LatLngs index order can be changed
        // after using setLatLngs but the markers are still on the same place
        this._cornerMarkers[(movedMarker._index! + 1) % 4].setLatLng(
          markerLatLngs[(correctIndex + 1) % 4]
        );
        this._cornerMarkers[(movedMarker._index! + 2) % 4].setLatLng(
          markerLatLngs[(correctIndex + 2) % 4]
        );
        this._cornerMarkers[(movedMarker._index! + 3) % 4].setLatLng(
          markerLatLngs[(correctIndex + 3) % 4]
        );
      } else {
        this._cornerMarkers.forEach((marker) => {
          marker.setLatLng(markerLatLngs[marker._index!]);
        });
      }
    }
  }
  // finds the 4 corners of the current bounding box
  // returns array of 4 LatLng objects in this order: Northwest corner, Northeast corner, Southeast corner, Southwest corner
  _findCorners() {
    const latlngs = this._layer.getLatLngs()[0] as L.LatLng[] | undefined;
    // A rectangle can be left with an empty or short ring. `calcAngle` and
    // `_getRotatedRectangle` then read `lat` on a missing corner, and global
    // edit has no catch.
    if (!latlngs?.[0] || !latlngs[1] || !latlngs[2]) {
      return [];
    }

    if (this._angle === undefined) {
      this.setInitAngle(calcAngle(this._map, latlngs[0], latlngs[1]) || 0);
    }

    return PM.Utils._getRotatedRectangle(
      latlngs[0],
      latlngs[2],
      this.getAngle(),
      this._map || (this as unknown as L.Map)
    );
  }
  /**
   * The rectangle's four corners in its own rotated frame, also when the
   * editor is off: northwest, northeast, southeast, southwest, as
   * `_findCorners` returns them. Projects with `map` when given, else the
   * editor's or the layer's map; empty without one or when the ring is short.
   * For @geoman-io packages.
   */
  unstable_corners(
    map: L.Map | undefined = this._map || this._layer._map
  ): L.LatLng[] {
    const latlngs = this._layer.getLatLngs()[0] as L.LatLng[] | undefined;
    if (!map || !latlngs?.[0] || !latlngs[1] || !latlngs[2]) {
      return [];
    }
    const angle = this._angle ?? (calcAngle(map, latlngs[0], latlngs[1]) || 0);
    return PM.Utils._getRotatedRectangle(latlngs[0], latlngs[2], angle, map);
  }
}

defineOptions(EditRectangle, {});
EditRectangle.prototype._shape = 'Rectangle';
Edit.Rectangle = EditRectangle;

export { EditRectangle };
export default EditRectangle;
