import * as L from 'leaflet';
import type { PM } from '@geoman-io/leaflet-geoman-free';

declare const map: L.Map;
declare const layer: L.Marker;
declare const evented: L.Evented;
declare const eventName: string;
type IsAny<T> = 0 extends 1 & T ? true : false;

// The wrong receiver uses Leaflet's custom-event fallback, not a Geoman payload.
map.on('pm:edit', (event) => {
  true satisfies IsAny<typeof event.layer>;
});
layer.once('pm:create', (event) => {
  true satisfies IsAny<typeof event.layer>;
});
evented.off('pm:create', (event) => {
  true satisfies IsAny<typeof event.layer>;
});

const onCreate = (event: PM.EventMap['pm:create']) => event.layer.addTo(map);
map
  .on('pm:create', onCreate)
  .once('pm:error', (event) => {
    false satisfies IsAny<typeof event.message>;
    event.message.toUpperCase();
  })
  .off('pm:create', onCreate);

// Listener maps retain native and plugin payloads and return the receiver.
const onMove = (event: L.MarkerEventMap['move']) => event.latlng;
const marker: L.Marker = layer
  .on({
    move: onMove,
    'pm:edit': (event) => {
      false satisfies IsAny<typeof event.layer>;
      event.layer.remove();
    },
  })
  .off({ move: onMove });
map.once({
  click: (event) => {
    false satisfies IsAny<typeof event.latlng>;
    event.latlng.wrap();
  },
  'pm:cut': (event) => {
    false satisfies IsAny<typeof event.originalLayer>;
    event.originalLayer.remove();
  },
});
marker.once('pm:cut', (event) => {
  false satisfies IsAny<typeof event.originalLayer>;
  event.originalLayer.remove();
});
map.on('pm:intersect', (event) => {
  false satisfies IsAny<typeof event.intersection>;
});

map.on('click dblclick', () => {}).off();
layer.on(eventName, () => {}).off(eventName);
