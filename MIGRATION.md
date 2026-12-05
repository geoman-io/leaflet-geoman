# Migrating from Leaflet-Geoman 2.x to v3

Leaflet-Geoman v3 is the Leaflet 2 line. Leaflet-Geoman 2.x keeps supporting
Leaflet 1. This guide lists what you may have to change in an app that uses
Leaflet-Geoman Free 2.x. The [changelog](CHANGELOG.md) has every change.

Most apps need only the first section: load Leaflet 2 and Leaflet-Geoman the new
way. The rest matters if you subclass Geoman's classes, rely on how options,
groups or drag events behaved in 2.x, or use the TypeScript types.

## Leaflet 2 and loading

- **Leaflet 2 is required** (peer dependency `leaflet ^2.0.0-beta.4`). Follow
  Leaflet's own upgrade notes first.
- **As an ES module**, import Leaflet and Leaflet-Geoman. The import adds `pm`
  to maps and layers created afterwards; `PM` is the module's export instead of
  `L.PM`:

  ```js
  import * as L from 'leaflet';
  import { PM } from '@geoman-io/leaflet-geoman-free';
  import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';

  PM.setOptIn(true); // was L.PM.setOptIn(true)
  ```

  The module also exports `PMButton`, which was `L.Control.PMButton`.

- **ES modules only.** The package has no CommonJS build, so `import` it
  instead of `require`.
- **As a script**, load Leaflet's `leaflet-global.js`, then
  `dist/leaflet-geoman-global.js`. It adds `L.PM` and `L.Control.PMButton` to the
  global `L`, as 2.x did. `dist/leaflet-geoman.js` and
  `dist/leaflet-geoman.min.js` are now ES modules, so a `<script src>` that
  loaded them in 2.x fails to parse: load `dist/leaflet-geoman-global.js` or
  `dist/leaflet-geoman-global.min.js` instead. Pin the major version in CDN
  URLs.
- **Development warnings.** The script build's `.js` and the ES module without a
  bundler log warnings for options, such as an unknown option name. Both
  `.min.js` files and an ES module bundled with `process.env.NODE_ENV` set to
  `production` don't. The warning for a `mouse*` event name (see below) is
  logged in every build.

## Pointer events

Leaflet 2 fires pointer events instead of mouse events. The options that take an
event name, `finishOn`, `addVertexOn` and `removeVertexOn`, now take
`pointerdown`, `pointerover` and `pointerout` instead of `mousedown`,
`mouseover` and `mouseout`. The old names still work: Leaflet-Geoman uses the
matching pointer event and warns once per name. Change them to stop the
warning.

## Classes and custom draw tools

Leaflet 2 has no `Class.extend`, and Leaflet-Geoman's classes are now ES
classes.

- `extend`, `include`, `mergeOptions` and `addInitHook` are gone from `L.PM.Map`,
  `L.PM.Toolbar`, `L.PM.Draw`, `L.PM.Edit`, the draw tools and the editors, and so
  is their `initialize` method. Subclass with `class X extends L.PM.Draw.Polygon`
  and call `super(map)` (`super(layer)` for an editor). To add
  or change a method on every instance, patch the prototype.
- The draw tools now extend `L.PM.DrawTool`, not `L.PM.Draw`. `map.pm.Draw` is
  only the map's registry of tools: it keeps `getShapes`, `getActiveShape`,
  `enable`, `disable` and `createNewDrawInstance`, and no longer has `options`,
  `setOptions`, `getOptions`, `setPathOptions` or `getShape`, which never reached
  the tools. Set tool options with `enableDraw(shape, options)` or
  `setGlobalOptions`. The tools' shared defaults are on
  `L.PM.DrawTool.prototype.options`.
- A 2.x tool written as `L.PM.Draw.extend({...})` becomes `class X extends L.PM.DrawTool` with its own `enable`, `disable`, `enabled` and `toggle`, or
  extends the built-in tool it is closest to.

## Options

- **A layer's own options win.** Options resolve as defaults, then global
  options, then the layer's own options from `layer.pm.setOptions()` or
  `layer.pm.enable(options)`. In 2.x, `setGlobalOptions` overwrote them on every
  layer. If you relied on that, set the option on the layer again.
- **Options passed to `enableGlobalEditMode(options)`** apply to the layers
  until options are next applied, but no longer count as each layer's own options.
- **Array options replace.** `setGlobalOptions({ snappingOrder: [...] })` stores
  the array you pass, instead of merging it index by index into the old one.
- **`setPathOptions(style, { merge: true })`** builds a new style object. It no
  longer changes the object you passed to an earlier call, or
  `getGlobalOptions().pathOptions`.
- **Unknown options warn** in development builds, once per name, and are still
  stored. A value that isn't an object is ignored. Leaflet-Geoman Pro's options,
  such as `measurements`, count as unknown in Free.
- **Custom event payload keys** replace the built-in ones instead of being
  deep-merged into them.
- **`setLang(lang, override, fallback)`** no longer writes the override into the
  fallback language, so switching back to the fallback shows its built-in text.

## Layer groups

Group membership is now read from Leaflet. With `syncLayersOnDrag: true`, a
plain `L.LayerGroup` that is not on the map no longer drags its layers together;
add the group to the map or use an `L.FeatureGroup`. The internal
`_parentLayerGroup` and `LayerGroup.pm._layers` are gone.

## Dragging and rotating

- **Synced drag fires fewer events.** With `syncLayersOnDrag`, each layer fires
  `pm:drag` and `pm:change` once per pointer move. In 2.x every synced layer
  fired them once per synced layer. `pm:dragstart`, `pm:dragend` and `pm:edit`
  fire for the pressed layer first, then for the others in group order.
- **A layer drag follows the pointer outside the map.** In 2.x the layer stopped
  at the map's edge; in v3 it keeps following the pointer until it is released.
- **Rotate mode shows one handle per layer**, above the shape's top edge,
  instead of turning every vertex into a rotate handle. The handle has the
  classes `marker-icon marker-icon-rotate`. `limitMarkersToCount` no longer
  applies in rotate mode.
- **New, off by default:** `setGlobalOptions({ combineModes: true })` lets edit,
  drag and rotate mode be on together.

## TypeScript

- The declarations build on the types that ship with Leaflet 2. Remove
  `@types/leaflet`. Geoman's events extend Leaflet's `MapEventMap` and
  `LayerEventMap`.
- `indexPath` is typed `number[]` (or `number[] | undefined` on events that can
  come from a Circle or CircleMarker), matching its runtime value.
- Leaflet-Geoman Pro's options, methods and events are no longer declared in
  Free's types; a Leaflet-Geoman Pro build for Leaflet 2 adds its own. Free's
  translations no longer contain Pro's texts (such as
  `buttonTitles.snappingButton`, `pinningButton` and the `measurements`
  strings), and `map.pm.Toolbar.options.snappingOption` is `undefined` where
  2.x had `true`.

## Errors and Pro

- `pm:error` fires on the map before more errors, as it did in Leaflet-Geoman
  Pro 2.x: from the toolbar, `enableDraw` with an empty shape,
  `createNewDrawInstance`, Cut, Rectangle and Text. The thrown and logged errors are unchanged.
- Loading Leaflet-Geoman Free and a Leaflet-Geoman Pro build for Leaflet 2 for
  the same Leaflet throws when a map gets `pm`, naming both. Load only one of
  them.
- `L.PM.edition` is `'free'` in Free, and `L.PM.freeVersion` is the version of
  Free a build contains.

## What stays the same

These were considered for v3 and dropped, so 2.x code keeps working:

- **`snappable` and `draggable` keep their names.** They are not renamed to
  `allowSnapping` and `allowDragging`.
- **`pm` is still created when a map or layer is constructed.** With
  `L.PM.setOptIn(true)`, a layer created without `pmIgnore: false` has no `pm`;
  set `layer.options.pmIgnore = false` and call `L.PM.reInitLayer(layer)`, as in
  2.x.
- **The 2.x aliases still work:** `enableDraw('Poly')` draws a Polygon,
  `map.pm.globalEditEnabled()` still exists, and the CircleMarker option
  `editable` still sets `resizeableCircleMarker`.
