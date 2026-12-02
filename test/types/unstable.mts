import * as L from 'leaflet';
import {
  PM,
  PMButton,
  DrawTool,
  DrawPolygon,
  DrawCut,
  EditLine,
  type UnstableMarkerFilter,
  EditRectangle,
  Toolbar,
  addTranslations,
  applyMixins,
  registerButtonName,
  type UnstableChange,
  type UnstableValidator,
  Map as GeomanMap,
} from '@geoman-io/leaflet-geoman-free/unstable';

const enabled: boolean = new L.Map('other').pm.globalDrawModeEnabled();

class Star extends DrawPolygon {
  probe(): string {
    return this.getShape() ?? '';
  }
}
const map = new L.Map('map');
const star = new Star(map);
const shape: string | undefined = star.getShape();

class Custom extends DrawTool {
  enable() {}
  disable() {}
  enabled() {
    return false;
  }
  toggle() {}
}
applyMixins(Custom, { extra() {} });

// @ts-expect-error a tool must implement toggle()
class Incomplete extends DrawTool {
  enable() {}
  disable() {}
  enabled() {
    return false;
  }
}

// @ts-expect-error the type is resolved, not any
const wrong: number = new EditLine(new L.Polyline([])).getShape();

new PMButton({ name: 'custom', position: 'topleft' });

addTranslations('xx', { buttonTitles: { drawMarkerButton: 'Pin' } });
registerButtonName('Star', 'drawStar');
const hint: L.Marker | L.CircleMarker | null = star.unstable_hintMarker();
const hintLine: L.Polyline | null = star.unstable_hintLine();
star.unstable_fireModeToggled();
const corners: L.LatLng[] = new EditRectangle(
  new L.Rectangle([
    [0, 0],
    [1, 1],
  ])
).unstable_corners(map);
// map.pm is typed by the public PM.PMMap; ./unstable consumers use Toolbar
(map.pm.Toolbar as unknown as Toolbar).createCustomControl({
  name: 'drawStar',
  unstable_jsClass: 'Star',
});

Toolbar.unstable_addButtonDefiner((toolbar: Toolbar, add) =>
  add('probe', new PMButton({ name: 'probe', position: 'topleft' }))
);
Toolbar.unstable_addButtonFilter(
  (name: string, _button, options, toolbar: Toolbar) =>
    name !== 'probe' || (!!options.drawMarker && toolbar.isVisible)
);
Toolbar.unstable_addToggleResolver((name: string, toolbar: Toolbar) =>
  name === 'subMode' && toolbar.isVisible ? 'probe' : undefined
);
const validator: UnstableValidator = (change: UnstableChange) =>
  change.action !== 'drag' || change.delta.lat < 1;
map.pm.unstable_validators.push(validator);
const handlers = new EditRectangle(
  new L.Rectangle([
    [0, 0],
    [1, 1],
  ])
).unstable_cornerDragHandlers();
const drag: L.LeafletEventHandlerFn = handlers.drag;
new EditLine(new L.Polygon([])).unstable_discardChanges();
const inserted: L.Marker | undefined = new EditLine(
  new L.Polygon([])
).unstable_insertVertex([0, 0], new L.LatLng(0, 0));
void inserted;
const cutTarget: L.Polyline | null = new DrawCut(map).unstable_cutTarget(
  new L.Polygon([])
);
void cutTarget;
const markerFilter: UnstableMarkerFilter = (pm, markers: L.Marker[]) =>
  markers.slice(1);
EditLine.unstable_addMarkerFilter(markerFilter);
// Leaflet-Geoman Pro identifies its copy of Free
PM.edition = 'pro';
PM.version = '3.0.0';
GeomanMap.unstable_addInitHook((pm: GeomanMap) => {
  const container: HTMLElement = pm.map.getContainer();
  void container;
});
const disableMode: () => void = map.pm.unstable_registerMode('probe', {
  enabled: () => false,
  disable() {},
  button: 'probe',
});

export {
  drag,
  disableMode,
  PM,
  enabled,
  shape,
  wrong,
  Incomplete,
  hint,
  corners,
};
