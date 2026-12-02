import * as L from 'leaflet';
import get from 'lodash/get';
import { PM } from '../PM';
import translations from '../../assets/translations';
import { mergeOptions } from './options';

/**
 * Deep-merges `tree` into the translations of `lang`, which need not exist
 * yet. `lang` is trimmed and lowercased; pass the key `setLang` resolves to,
 * such as `de` or `pt_br`. Rendered buttons update on the next `setLang` or
 * toolbar reinit, and a later `setLang(lang, override)` rebuilds the language
 * from its fallback. For @geoman-io packages, through ./unstable.
 */
export function addTranslations(lang: string, tree: object) {
  lang = lang.trim().toLowerCase();
  translations[lang] = mergeOptions(mergeOptions({}, translations[lang]), tree);
}

// The toolbar button of each shape or mode
const buttonNames: Record<string, string> = {
  Marker: 'drawMarker',
  Circle: 'drawCircle',
  Polygon: 'drawPolygon',
  Rectangle: 'drawRectangle',
  Line: 'drawPolyline',
  CircleMarker: 'drawCircleMarker',
  Edit: 'editMode',
  Drag: 'dragMode',
  Cut: 'cutPolygon',
  Removal: 'removalMode',
  Rotate: 'rotateMode',
  Text: 'drawText',
};

/**
 * Names the toolbar button of a shape or mode that isn't built in, so the
 * toolbar and the draw registry accept either name. For @geoman-io packages,
 * through ./unstable.
 */
export function registerButtonName(shape: string, button: string) {
  // The table the toolbar reads, so the `Polyline` alias counts as taken
  const taken = shapeButtonNames()[shape];
  if (taken === button) {
    return;
  }
  if (taken) {
    throw new TypeError(`Shape ${shape} already has the button ${taken}`);
  }
  const owner = shapeOfButtonName(button);
  if (owner) {
    throw new TypeError(`Button ${button} already belongs to ${owner}`);
  }
  buttonNames[shape] = button;
}

/** The button of each shape, plus the `Polyline` alias of `Line`. */
export function shapeButtonNames(): Record<string, string> {
  return { ...buttonNames, Polyline: 'drawPolyline' };
}

/** The shape of a button name, or undefined when it isn't one. */
export function shapeOfButtonName(button: string) {
  return Object.keys(buttonNames).find(
    (shape) => buttonNames[shape] === button
  );
}

export function getTranslation(path: string): string {
  const lang = PM.activeLang;
  // if translation is not found, fallback to english
  return (get(translations[lang], path) ||
    get(translations.en, path) ||
    path) as string;
}

export function hasFinePointer() {
  // If matchMedia is unavailable (older browsers), assume desktop
  if (!window.matchMedia) {
    return true;
  }
  // Only treat as touch device if coarse pointer is explicitly detected.
  // This handles headless browsers (like Cypress) where neither fine nor coarse may match.
  const hasCoarse = window.matchMedia('(pointer: coarse)').matches;
  if (hasCoarse) {
    return false;
  }
  // Default to desktop behavior
  return true;
}

/**
 * A ring cannot be a polygon when it has fewer than three distinct positions,
 * or every position is exactly collinear. A float cross-product of zero is the
 * same test as three clicks on one straight line; a thin triangle is not zero.
 */
export function isDegenerateLatLngRing(
  latlngs: ReadonlyArray<{ lat: number; lng: number }>
): boolean {
  if (
    latlngs.some(
      (latlng) => !Number.isFinite(latlng.lat) || !Number.isFinite(latlng.lng)
    )
  ) {
    return true;
  }
  let origin: { lat: number; lng: number } | null = null;
  let other: { lat: number; lng: number } | null = null;
  for (const latlng of latlngs) {
    if (!origin) {
      origin = latlng;
      continue;
    }
    if (latlng.lat !== origin.lat || latlng.lng !== origin.lng) {
      other = latlng;
      break;
    }
  }
  if (!origin || !other) {
    return true;
  }
  return latlngs.every((latlng) => {
    const cross =
      (other.lng - origin.lng) * (latlng.lat - origin.lat) -
      (other.lat - origin.lat) * (latlng.lng - origin.lng);
    return cross === 0;
  });
}

export function hasValues(list: readonly unknown[]): boolean {
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];

    if (Array.isArray(item)) {
      if (hasValues(item)) {
        return true;
      }
    } else if (item !== null && item !== undefined && item !== '') {
      return true;
    }
  }

  return false;
}

export function removeEmptyCoordRings<T extends unknown[]>(arr: T): T;
export function removeEmptyCoordRings(arr: unknown[]): unknown[] {
  return arr.reduce<unknown[]>((result, item) => {
    if ((item as { length?: number }).length !== 0) {
      const newItem = Array.isArray(item) ? removeEmptyCoordRings(item) : item;
      if (Array.isArray(newItem)) {
        if (newItem.length !== 0) {
          result.push(newItem);
        }
      } else {
        result.push(newItem);
      }
    }
    return result;
  }, [] as unknown[]);
}

// Code from https://stackoverflow.com/a/24153998/8283938
function destinationVincenty(
  lonlat: L.LatLng,
  brng: number,
  dist: number
): L.LatLng {
  // rewritten to work with leaflet
  const VincentyConstants = {
    a: (L.EarthCRS as L.CRS & { R: number }).R,
    b: 6356752.3142,
    f: 1 / 298.257223563,
  };

  const { a, b, f } = VincentyConstants;
  const lon1 = lonlat.lng;
  const lat1 = lonlat.lat;
  const s = dist;
  const pi = Math.PI;
  const alpha1 = (brng * pi) / 180; // converts brng degrees to radius
  const sinAlpha1 = Math.sin(alpha1);
  const cosAlpha1 = Math.cos(alpha1);
  const tanU1 =
    (1 - f) * Math.tan((lat1 * pi) / 180 /* converts lat1 degrees to radius */);
  const cosU1 = 1 / Math.sqrt(1 + tanU1 * tanU1);
  const sinU1 = tanU1 * cosU1;
  const sigma1 = Math.atan2(tanU1, cosAlpha1);
  const sinAlpha = cosU1 * sinAlpha1;
  const cosSqAlpha = 1 - sinAlpha * sinAlpha;
  const uSq = (cosSqAlpha * (a * a - b * b)) / (b * b);
  const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
  const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
  let sigma = s / (b * A);
  let sigmaP = 2 * Math.PI;

  let cos2SigmaM!: number;
  let sinSigma!: number;
  let cosSigma!: number;
  while (Math.abs(sigma - sigmaP) > 1e-12) {
    cos2SigmaM = Math.cos(2 * sigma1 + sigma);
    sinSigma = Math.sin(sigma);
    cosSigma = Math.cos(sigma);
    const deltaSigma =
      B *
      sinSigma *
      (cos2SigmaM +
        (B / 4) *
          (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) -
            (B / 6) *
              cos2SigmaM *
              (-3 + 4 * sinSigma * sinSigma) *
              (-3 + 4 * cos2SigmaM * cos2SigmaM)));
    sigmaP = sigma;
    sigma = s / (b * A) + deltaSigma;
  }
  const tmp = sinU1 * sinSigma - cosU1 * cosSigma * cosAlpha1;
  const lat2 = Math.atan2(
    sinU1 * cosSigma + cosU1 * sinSigma * cosAlpha1,
    (1 - f) * Math.sqrt(sinAlpha * sinAlpha + tmp * tmp)
  );
  const lambda = Math.atan2(
    sinSigma * sinAlpha1,
    cosU1 * cosSigma - sinU1 * sinSigma * cosAlpha1
  );
  const C = (f / 16) * cosSqAlpha * (4 + f * (4 - 3 * cosSqAlpha));
  const lam =
    lambda -
    (1 - C) *
      f *
      sinAlpha *
      (sigma +
        C *
          sinSigma *
          (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));
  // const revAz = Math.atan2(sinAlpha, -tmp);  // final bearing
  const lamFunc = lon1 + (lam * 180) / pi; // converts lam radius to degrees
  const lat2a = (lat2 * 180) / pi; // converts lat2a radius to degrees

  return new L.LatLng(lamFunc, lat2a);
}

export function createGeodesicPolygon(
  origin: L.LatLng,
  radius: number,
  sides: number,
  rotation: number,
  withBearing = true
) {
  let trueAngle;
  let newLonlat;
  let geomPoint;
  const points = [];

  for (let i = 0; i < sides; i += 1) {
    if (withBearing) {
      trueAngle = (i * 360) / sides + rotation;
      newLonlat = destinationVincenty(origin, trueAngle, radius);
      geomPoint = new L.LatLng(newLonlat.lng, newLonlat.lat);
    } else {
      const pLat = origin.lat + Math.cos((2 * i * Math.PI) / sides) * radius;
      const pLng = origin.lng + Math.sin((2 * i * Math.PI) / sides) * radius;
      geomPoint = new L.LatLng(pLat, pLng);
    }
    points.push(geomPoint);
  }

  return points;
}

/* Copied from L.GeometryUtil */
function destination(
  latlng: L.LatLng,
  heading: number,
  distance: number
): L.LatLng {
  if (
    !latlng ||
    !Number.isFinite(latlng.lat) ||
    !Number.isFinite(latlng.lng) ||
    !Number.isFinite(heading) ||
    !Number.isFinite(distance)
  ) {
    return latlng;
  }
  heading = (heading + 360) % 360;
  const rad = Math.PI / 180;
  const radInv = 180 / Math.PI;
  const { R } = L.EarthCRS as L.CRS & { R: number }; // approximation of Earth's radius
  const lon1 = latlng.lng * rad;
  const lat1 = latlng.lat * rad;
  const rheading = heading * rad;
  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);
  const cosDistR = Math.cos(distance / R);
  const sinDistR = Math.sin(distance / R);
  const lat2 = Math.asin(
    sinLat1 * cosDistR + cosLat1 * sinDistR * Math.cos(rheading)
  );
  let lon2 =
    lon1 +
    Math.atan2(
      Math.sin(rheading) * sinDistR * cosLat1,
      cosDistR - sinLat1 * Math.sin(lat2)
    );
  lon2 *= radInv;

  const optA = lon2 - 360;
  const optB = lon2 < -180 ? lon2 + 360 : lon2;

  lon2 = lon2 > 180 ? optA : optB;
  const resultLat = lat2 * radInv;
  if (!Number.isFinite(resultLat) || !Number.isFinite(lon2)) {
    return latlng;
  }
  return new L.LatLng(resultLat, lon2);
}
/* Copied from L.GeometryUtil */
export function calcAngle(
  map: L.Map,
  latlngA: L.LatLngExpression,
  latlngB: L.LatLngExpression
): number {
  // project() keeps fractional pixels; Leaflet 1's latLngToContainerPoint
  // rounds them, which skews the angle of short or small edges
  const pointA = map.project(latlngA);
  const pointB = map.project(latlngB);
  let angleDeg =
    (Math.atan2(pointB.y - pointA.y, pointB.x - pointA.x) * 180) / Math.PI + 90;
  angleDeg += angleDeg < 0 ? 360 : 0;
  return angleDeg;
}

export function destinationOnLine(
  map: L.Map,
  latlngA: L.LatLng,
  latlngB: L.LatLng,
  distance: number
): L.LatLng {
  const angleDeg = calcAngle(map, latlngA, latlngB);
  return destination(latlngA, angleDeg, distance);
}

// this function is used with the .sort(prioritiseSort(key, sortingOrder)) function of arrays
export function prioritiseSort(
  key: string,
  _sortingOrder?: Record<string, number> | null,
  order: 'asc' | 'desc' = 'asc'
): (a: unknown, b: unknown) => number {
  /* the sorting order has all possible keys (lowercase) with the index and then it is sorted by the key on the object */

  if (!_sortingOrder || Object.keys(_sortingOrder).length === 0) {
    return (a, b) => (a as number) - (b as number); // default sort method
  }

  // change the keys to lowercase
  const keys = Object.keys(_sortingOrder);
  let objKey;
  let n = keys.length - 1;
  const sortingOrder: Record<string, number> = {};
  while (n >= 0) {
    objKey = keys[n];
    sortingOrder[objKey.toLowerCase()] = _sortingOrder[objKey];
    n -= 1;
  }

  function getShape(layer: L.Layer) {
    if (layer instanceof L.Marker) {
      return 'Marker';
    }
    if (layer instanceof L.Circle) {
      return 'Circle';
    }
    if (layer instanceof L.CircleMarker) {
      return 'CircleMarker';
    }
    if (layer instanceof L.Rectangle) {
      return 'Rectangle';
    }
    if (layer instanceof L.Polygon) {
      return 'Polygon';
    }
    if (layer instanceof L.Polyline) {
      return 'Line';
    }
    return undefined;
  }

  return (a, b) => {
    let keyA;
    let keyB;
    if (key === 'instanceofShape') {
      keyA = getShape((a as { layer: L.Layer }).layer)!.toLowerCase();
      keyB = getShape((b as { layer: L.Layer }).layer)!.toLowerCase();
      if (!keyA || !keyB) return 0;
    } else {
      if (
        !(a as object).hasOwnProperty(key) ||
        !(b as object).hasOwnProperty(key)
      )
        return 0;
      keyA = (a as Record<string, string>)[key].toLowerCase();
      keyB = (b as Record<string, string>)[key].toLowerCase();
    }

    const first =
      keyA in sortingOrder ? sortingOrder[keyA] : Number.MAX_SAFE_INTEGER;

    const second =
      keyB in sortingOrder ? sortingOrder[keyB] : Number.MAX_SAFE_INTEGER;

    let result = 0;
    if (first < second) result = -1;
    else if (first > second) result = 1;
    return order === 'desc' ? result * -1 : result;
  };
}

export function copyLatLngs(layer: L.Polyline, latlngs = layer.getLatLngs()) {
  if (layer instanceof L.Polygon) {
    return new L.Polygon(latlngs).getLatLngs();
  }
  return new L.Polyline(latlngs as L.LatLng[] | L.LatLng[][]).getLatLngs();
}

// Replaces the lat value with the MAX_LATITUDE of CRS if it is lower / higher
export function fixLatOffset(latlng: L.LatLng, map: L.Map): L.LatLng {
  const projection = map.options.crs?.projection as
    | { MAX_LATITUDE?: number }
    | undefined;
  if (projection?.MAX_LATITUDE) {
    const max = projection.MAX_LATITUDE;
    latlng.lat = Math.max(Math.min(max, latlng.lat), -max);
  }
  return latlng;
}

export function getRenderer(layer: L.Map | L.Layer): L.Renderer {
  // the renderer the layer was given, or the one Leaflet set when it was
  // added; markers have none
  return (layer as L.Path).options.renderer || (layer as L.Path)._renderer;
}

const warnedMouseEvents = new Set<string>();

/**
 * Leaflet 2 fires pointer events instead of mouse events, so an option such
 * as `finishOn: 'mousedown'` from Leaflet-Geoman 2.x would never fire. Map
 * those names to their pointer events and warn once per name.
 */
export function toPointerEventName<T extends string | null | undefined>(
  type: T
): T {
  if (typeof type !== 'string') {
    return type;
  }
  return type.replace(/\bmouse(down|up|move|over|out)\b/g, (name, suffix) => {
    const pointerName = `pointer${suffix}`;
    if (!warnedMouseEvents.has(name)) {
      warnedMouseEvents.add(name);
      console.warn(
        `Leaflet-Geoman: Leaflet 2 has no '${name}' event, using '${pointerName}' instead.`
      );
    }
    return pointerName;
  }) as T;
}

// Fires `pm:error` on the map, with the payload shape Leaflet-Geoman Pro 2.x
// used, before or instead of a thrown or logged error. Does nothing without
// a map, so the caller's own error still reaches it.
export function fireError(
  map: L.Map | undefined,
  source: string,
  message: string,
  payload?: unknown
) {
  if (map) {
    PM.Utils._fireEvent(map, 'pm:error', { payload, message, source });
  }
}
