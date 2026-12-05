import * as L from 'leaflet';

// Augments the types that ship with Leaflet 2
declare module 'leaflet' {
  /**
   * Extends built in leaflet Layer Options.
   */
  interface LayerOptions {
    pmIgnore?: boolean;
    snapIgnore?: boolean;
  }

  /**
   * Extends built in leaflet Map Options.
   */
  interface MapOptions {
    pmIgnore?: boolean;
  }

  /**
   * Extends built in leaflet Map.
   */
  interface Map {
    pm: PM.PMMap;
  }

  /**
   * Extends built in leaflet Path.
   */
  interface Path {
    pm: PM.PMLayer;
  }
  /**
   * Extends built in leaflet ImageOverlay.
   */
  interface ImageOverlay {
    pm: PM.PMLayer;
  }

  /**
   * Extends built in leaflet LayerGroup.
   */
  interface LayerGroup {
    pm: PM.PMLayerGroup;
  }

  /**
   * Extends built in leaflet MarkerOptions with options for Text-Layer
   */
  interface MarkerOptions {
    textMarker?: boolean;
    text?: string;
  }

  /**
   * Extends built in leaflet Marker.
   */
  interface Marker {
    pm: PM.PMLayer;
  }

  // pm:* payloads follow the object that fires them. `on`/`once`/`off` stay on
  // Evented: redeclaring them on Map or Layer hides Leaflet's signatures.
  interface MapEventMap extends PM.MapEventMap, PM.SharedEventMap {}
  interface LayerEventMap extends PM.LayerEventMap, PM.SharedEventMap {}

  interface Evented<O extends object = object, E extends object = {}> {
    on<K extends keyof E & string>(
      type: K,
      fn: PM.ScopedHandler<K, E, this>,
      context?: unknown
    ): this;
    on<K extends string>(
      type: K,
      fn: PM.ScopedHandler<K, E, this>,
      context?: unknown
    ): this;
    on<M>(eventMap: L.ListenerMap<M, E, this>, context?: unknown): this;
    once<K extends keyof E & string>(
      type: K,
      fn: PM.ScopedHandler<K, E, this>,
      context?: unknown
    ): this;
    once<K extends string>(
      type: K,
      fn: PM.ScopedHandler<K, E, this>,
      context?: unknown
    ): this;
    once<M>(eventMap: L.ListenerMap<M, E, this>, context?: unknown): this;
    off<K extends keyof E & string>(
      type: K,
      fn?: PM.ScopedHandler<K, E, this>,
      context?: unknown
    ): this;
    off<K extends string>(
      type: K,
      fn?: PM.ScopedHandler<K, E, this>,
      context?: unknown
    ): this;
    off<M>(eventMap: L.ListenerMap<M, E, this>, context?: unknown): this;
    off(): this;
  }
}

export declare namespace PM {
  /**
   * One event listener. A known name keeps that payload. A space-separated
   * list stays open (`pm:create layeradd`). Any other name is a plain Leaflet
   * event, so pm-only fields are rejected.
   */
  export type ScopedHandler<K extends string, E, T> = (
    event: (K extends keyof E
      ? E[K] & L.LeafletEvent & Record<string, any>
      : K extends `${string} ${string}`
        ? L.LeafletEvent & Record<string, any>
        : L.LeafletEvent) & { target: T }
  ) => void;

  export type MapEventName =
    | 'pm:create'
    | 'pm:drawstart'
    | 'pm:drawend'
    | 'pm:union'
    | 'pm:difference'
    | 'pm:copylayer'
    | 'pm:selectionadd'
    | 'pm:selectionremove'
    | 'pm:lasso-select'
    | 'pm:langchange'
    | 'pm:buttonclick'
    | 'pm:actionclick'
    | 'pm:keyevent'
    | 'pm:globaloptionschanged'
    | 'pm:autotracestart'
    | 'pm:autotracelinechange'
    | 'pm:autotraceend'
    | 'pm:globalsplitmodetoggled'
    | 'pm:globaleditmodetoggled'
    | 'pm:globaldrawmodetoggled'
    | 'pm:globalremovalmodetoggled'
    | 'pm:globalcutmodetoggled'
    | 'pm:globaldragmodetoggled'
    | 'pm:globalrotatemodetoggled'
    | 'pm:globalscalemodetoggled'
    | 'pm:globalunionmodetoggled'
    | 'pm:globaldifferencemodetoggled'
    | 'pm:globalcopylayermodetoggled'
    | 'pm:globallassomodetoggled'
    | 'pm:globallinesimplificationmodetoggled'
    | 'pm:globalbringtofrontmodetoggled'
    | 'pm:globalbringtobackmodetoggled'
    | 'pm:globalcancel'
    | 'pm:error';

  export type LayerEventName =
    | 'pm:snapdrag'
    | 'pm:snap'
    | 'pm:unsnap'
    | 'pm:centerplaced'
    | 'pm:edit'
    | 'pm:vertexadded'
    | 'pm:vertexremoved'
    | 'pm:vertexclick'
    | 'pm:markerdragstart'
    | 'pm:markerdrag'
    | 'pm:markerdragend'
    | 'pm:layerreset'
    | 'pm:change'
    | 'pm:textchange'
    | 'pm:textfocus'
    | 'pm:textblur'
    | 'pm:containmentviolation'
    | 'pm:intersectionviolation'
    | 'pm:cancel'
    | 'pm:undoremove'
    | 'pm:update'
    | 'pm:enable'
    | 'pm:disable'
    | 'pm:dragstart'
    | 'pm:drag'
    | 'pm:dragend'
    | 'pm:dragenable'
    | 'pm:dragdisable';

  export type SharedEventName =
    | 'pm:remove'
    | 'pm:cut'
    | 'pm:split'
    | 'pm:rotateenable'
    | 'pm:rotatedisable'
    | 'pm:rotatestart'
    | 'pm:rotate'
    | 'pm:rotateend'
    | 'pm:scaleenable'
    | 'pm:scaledisable'
    | 'pm:scalestart'
    | 'pm:scale'
    | 'pm:scaleend'
    | 'pm:intersect';

  export interface MapEventMap extends Pick<EventMap, MapEventName> {}
  export interface LayerEventMap extends Pick<EventMap, LayerEventName> {}
  export interface SharedEventMap extends Pick<EventMap, SharedEventName> {}

  /** The payload of each Leaflet-Geoman event, by event type. */
  interface EventMap {
    'pm:remove': Parameters<RemoveEventHandler>[0] & L.LeafletEvent;
    'pm:cut': Parameters<CutEventHandler>[0] & L.LeafletEvent;
    'pm:rotateenable': Parameters<RotateEnableEventHandler>[0] & L.LeafletEvent;
    'pm:rotatedisable': Parameters<RotateDisableEventHandler>[0] &
      L.LeafletEvent;
    'pm:rotatestart': Parameters<RotateStartEventHandler>[0] & L.LeafletEvent;
    'pm:rotate': Parameters<RotateEventHandler>[0] & L.LeafletEvent;
    'pm:rotateend': Parameters<RotateEndEventHandler>[0] & L.LeafletEvent;
    'pm:snapdrag': Parameters<SnapEventHandler>[0] & L.LeafletEvent;
    'pm:snap': Parameters<SnapEventHandler>[0] & L.LeafletEvent;
    'pm:unsnap': Parameters<SnapEventHandler>[0] & L.LeafletEvent;
    'pm:centerplaced': Parameters<CenterPlacedEventHandler>[0] & L.LeafletEvent;
    'pm:edit': Parameters<EditEventHandler>[0] & L.LeafletEvent;
    'pm:create': Parameters<CreateEventHandler>[0] & L.LeafletEvent;
    'pm:vertexadded': (
      | Parameters<VertexAddedEventHandler>[0]
      | Parameters<VertexAddedEventHandler2>[0]
    ) &
      L.LeafletEvent;
    'pm:vertexremoved': Parameters<VertexRemovedEventHandler>[0] &
      L.LeafletEvent;
    'pm:vertexclick': Parameters<VertexClickEventHandler>[0] & L.LeafletEvent;
    'pm:markerdragstart': Parameters<MarkerDragStartEventHandler>[0] &
      L.LeafletEvent;
    'pm:markerdrag': Parameters<MarkerDragEventHandler>[0] & L.LeafletEvent;
    'pm:markerdragend': Parameters<MarkerDragEndEventHandler>[0] &
      L.LeafletEvent;
    'pm:layerreset': Parameters<LayerResetEventHandler>[0] & L.LeafletEvent;
    'pm:intersect': Parameters<IntersectEventHandler>[0] & L.LeafletEvent;
    'pm:change': Parameters<ChangeEventHandler>[0] & L.LeafletEvent;
    'pm:textchange': Parameters<TextChangeEventHandler>[0] & L.LeafletEvent;
    'pm:textfocus': Parameters<TextFocusEventHandler>[0] & L.LeafletEvent;
    'pm:textblur': Parameters<TextBlurEventHandler>[0] & L.LeafletEvent;
    'pm:update': Parameters<UpdateEventHandler>[0] & L.LeafletEvent;
    'pm:enable': Parameters<EnableEventHandler>[0] & L.LeafletEvent;
    'pm:disable': Parameters<DisableEventHandler>[0] & L.LeafletEvent;
    'pm:dragstart': Parameters<DragStartEventHandler>[0] & L.LeafletEvent;
    'pm:drag': Parameters<DragEventHandler>[0] & L.LeafletEvent;
    'pm:dragend': Parameters<DragEndEventHandler>[0] & L.LeafletEvent;
    'pm:dragenable': Parameters<DragEnableEventHandler>[0] & L.LeafletEvent;
    'pm:dragdisable': Parameters<DragDisableEventHandler>[0] & L.LeafletEvent;
    'pm:drawstart': Parameters<DrawStartEventHandler>[0] & L.LeafletEvent;
    'pm:drawend': Parameters<DrawEndEventHandler>[0] & L.LeafletEvent;
    'pm:langchange': Parameters<LangChangeEventHandler>[0] & L.LeafletEvent;
    'pm:buttonclick': Parameters<ButtonClickEventHandler>[0] & L.LeafletEvent;
    'pm:actionclick': Parameters<ActionClickEventHandler>[0] & L.LeafletEvent;
    'pm:keyevent': Parameters<KeyboardKeyEventHandler>[0] & L.LeafletEvent;
    'pm:globaloptionschanged': Parameters<GlobalOptionsChangedEventHandler>[0] &
      L.LeafletEvent;
    'pm:globaleditmodetoggled': Parameters<GlobalEditModeToggledEventHandler>[0] &
      L.LeafletEvent;
    'pm:globaldrawmodetoggled': Parameters<GlobalDrawModeToggledEventHandler>[0] &
      L.LeafletEvent;
    'pm:globalremovalmodetoggled': Parameters<GlobalRemovalModeToggledEventHandler>[0] &
      L.LeafletEvent;
    'pm:globalcutmodetoggled': Parameters<GlobalCutModeToggledEventHandler>[0] &
      L.LeafletEvent;
    'pm:globaldragmodetoggled': Parameters<GlobalDragModeToggledEventHandler>[0] &
      L.LeafletEvent;
    'pm:globalrotatemodetoggled': Parameters<GlobalRotateModeToggledEventHandler>[0] &
      L.LeafletEvent;
    'pm:error': Parameters<ErrorEventHandler>[0] & L.LeafletEvent;
  }

  /** The version of this edition: Leaflet-Geoman Free's, or Pro's in Leaflet-Geoman Pro. */
  export const version: string;

  /** Which edition this is. Loading both editions for the same Leaflet throws when a map gets `pm`. */
  export const edition: 'free' | 'pro';

  /** The version of Leaflet-Geoman Free this build contains. Equals `version` in Free. */
  export const freeVersion: string;

  /** Supported shape names. 'ImageOverlay' is in Edit Mode only. Also accepts custom shape name. */
  type SUPPORTED_SHAPES =
    | 'Marker'
    | 'Circle'
    | 'Line'
    | 'Rectangle'
    | 'Polygon'
    | 'Cut'
    | 'CircleMarker'
    | 'ImageOverlay'
    | 'Text'
    | string;

  type SupportLocales =
    | 'cz'
    | 'da'
    | 'de'
    | 'el'
    | 'en'
    | 'es'
    | 'fa'
    | 'fi'
    | 'fr'
    | 'hu'
    | 'id'
    | 'it'
    | 'ja'
    | 'ko'
    | 'ky'
    | 'nl'
    | 'no'
    | 'pl'
    | 'pt_br'
    | 'pt_pt'
    | 'ro'
    | 'ru'
    | 'sv'
    | 'tr'
    | 'ua'
    | 'zh'
    | 'zh_tw';

  /**
   * Changes default registration of leaflet-geoman on leaflet layers.
   *
   * @param optIn - if true, a layers pmIgnore property has to be set to false to get initiated.
   */
  function setOptIn(optIn: boolean): void;

  /**
   * Enable leaflet-geoman on an ignored layer.
   *
   * @param layer - re-reads layer.options.pmIgnore to initialize leaflet-geoman.
   */
  function reInitLayer(layer: L.Layer): void;

  /**
   * PM map interface.
   */
  interface PMMap
    extends
      PMDrawMap,
      PMEditMap,
      PMDragMap,
      PMRemoveMap,
      PMCutMap,
      PMRotateMap {
    Toolbar: PMMapToolbar;

    Keyboard: PMMapKeyboard;

    /**
     * Unstable, for `@geoman-io` packages: no semver guarantee.
     * Registers a map mode so it is exclusive with the built-in modes and exits on Escape.
     * Returns the function the mode calls when it turns on; it turns every other active mode off.
     * With `combineModes`, a mode that declares `targets` stays on next to a mode whose targets don't overlap,
     * such as `vertex` (edit), `body` (drag) and `rotate-handle` (rotate). `button` names its toolbar button.
     */
    unstable_registerMode(
      name: string,
      mode: {
        enabled(): boolean;
        disable(): void;
        targets?: string[];
        button?: string;
      }
    ): () => void;

    /** Unstable, for `@geoman-io` packages: no semver guarantee. Names of the active modes, such as `edit` or `draw:Polygon`. */
    unstable_activeModes(): string[];

    /** Adds the Toolbar to the map. */
    addControls(options?: ToolbarOptions): void;

    /** Toggle the visiblity of the Toolbar. */
    removeControls(): void;

    /** Returns true if the Toolbar is visible on the map. */
    controlsVisible(): boolean;

    /** Toggle the visiblity of the Toolbar. */
    toggleControls(): void;

    setLang(
      lang: SupportLocales,
      customTranslations?: Translations,
      fallbackLanguage?: string
    ): void;

    /** Set globalOptions and apply them. */
    setGlobalOptions(options: GlobalOptions): void;

    /** Apply the current globalOptions to all existing layers. */
    applyGlobalOptions(): void;

    /** Returns the globalOptions. */
    getGlobalOptions(): GlobalOptions;
  }

  class Translations {
    tooltips?: {
      placeMarker?: string;
      placeMarkerTouch?: string;
      firstVertex?: string;
      continueLine?: string;
      finishLine?: string;
      finishPoly?: string;
      finishRect?: string;
      startCircle?: string;
      finishCircle?: string;
      placeCircleMarker?: string;
      placeText?: string;
    };

    actions?: {
      finish?: string;
      cancel?: string;
      removeLastVertex?: string;
    };

    buttonTitles?: {
      drawMarkerButton?: string;
      drawPolyButton?: string;
      drawLineButton?: string;
      drawCircleButton?: string;
      drawRectButton?: string;
      editButton?: string;
      dragButton?: string;
      cutButton?: string;
      deleteButton?: string;
      drawCircleMarkerButton?: string;
      rotateButton?: string;
      drawTextButton?: string;
    };
  }

  type ACTION_NAMES = 'cancel' | 'removeLastVertex' | 'finish' | 'finishMode';

  class Action {
    text: string;
    onClick?: (e: any) => void;
    title?: string;
    name?: string;
    isActive?: () => boolean;
  }

  type TOOLBAR_CONTROL_ORDER =
    | 'drawMarker'
    | 'drawCircleMarker'
    | 'drawPolyline'
    | 'drawRectangle'
    | 'drawPolygon'
    | 'drawCircle'
    | 'editMode'
    | 'dragMode'
    | 'cutPolygon'
    | 'removalMode'
    | 'rotateMode'
    | 'drawText'
    | string;

  interface PMMapToolbar {
    /** Pass an array of button names to reorder the buttons in the Toolbar. */
    changeControlOrder(order?: TOOLBAR_CONTROL_ORDER[]): void;

    /** Receive the current order with. */
    getControlOrder(): TOOLBAR_CONTROL_ORDER[];

    /** The position of a block (draw, edit, custom, options) in the Toolbar can be changed. If not set, the value from position of the Toolbar is taken. */
    setBlockPosition(
      block: 'draw' | 'edit' | 'custom' | 'options',
      position: L.ControlPosition
    ): void;

    /** Returns all of the active buttons */
    getButtons(): Record<string, L.Control>;

    /** Returns the full button object or undefined if the name does not exist */
    getButton(name: string): L.Control | undefined;

    /** Checks whether a button has been mounted */
    controlExists(name: string): boolean;

    /** Returns all of the custom, active buttons */
    getButtonsInBlock(name: string): Record<string, L.Control>;

    /** Returns a Object with the positions for all blocks */
    getBlockPositions(): BlockPositions;

    /** To add a custom Control to the Toolbar */
    createCustomControl(options: CustomControlOptions): L.Control;

    /** Creates a copy of a draw Control. Returns the drawInstance and the control. */
    copyDrawControl(
      copyInstance: string,
      options: CustomControlOptions | string
    ): {
      drawInstance: DrawShape;
      control: L.Control;
    };

    /** Change the actions of an existing button. */
    changeActionsOfControl(
      name: string,
      actions: (ACTION_NAMES | Action)[]
    ): void;

    /** Disable button by control name */
    setButtonDisabled(name: TOOLBAR_CONTROL_ORDER, state: boolean): void;

    /** Deletes and removes a Control from the Toolbar */
    deleteControl(name: string): void;
  }

  type KEYBOARD_EVENT_TYPE = 'current' | 'keydown' | 'keyup';

  interface PMMapKeyboard {
    /** Pass an array of button names to reorder the buttons in the Toolbar. */
    getLastKeyEvent(type: KEYBOARD_EVENT_TYPE[]): KeyboardKeyEventHandler;

    /** Returns the current pressed key. [KeyboardEvent.key](https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/key). */
    getPressedKey(): string;

    /** Returns true if the `Shift` key is currently pressed. */
    isShiftKeyPressed(): boolean;

    /** Returns true if the `Alt` key is currently pressed. */
    isAltKeyPressed(): boolean;

    /** Returns true if the `Ctrl` key is currently pressed. */
    isCtrlKeyPressed(): boolean;

    /** Returns true if the `Meta` key is currently pressed. */
    isMetaKeyPressed(): boolean;
  }

  interface Button {
    /** Actions */
    actions?: (ACTION_NAMES | Action)[];

    /** Function fired after clicking the control. */
    afterClick?: () => void;

    /** CSS class with the Icon. */
    className?: string;

    /** If true, other buttons will be disabled on click (default: true) */
    disableOtherButtons?: boolean;

    /** Control can be toggled. */
    doToggle?: boolean;

    /** Extending Class f. ex. Line, Polygon, ... L.PM.Draw.EXTENDINGCLASS */
    jsClass?: string;

    /** Function fired when clicking the control. */
    onClick?: () => void;

    position?: L.ControlPosition;

    /** Text showing when you hover the control. */
    title?: string;

    /** Toggle state true -> enabled, false -> disabled (default: false) */
    toggleStatus?: boolean;

    /** Block of the control. */
    tool?: 'draw' | 'edit' | 'custom' | 'options';
  }

  interface CustomControlOptions {
    /** Name of the control */
    name: string;

    /** Block of the control. */
    block?: 'draw' | 'edit' | 'custom' | 'options';

    /** Text showing when you hover the control. */
    title?: string;

    /** CSS class with the Icon. */
    className?: string;

    /** Function fired when clicking the control. */
    onClick?: () => void;

    /** Function fired after clicking the control. */
    afterClick?: () => void;

    /** Actions */
    actions?: (ACTION_NAMES | Action)[];

    /** Control can be toggled. */
    toggle?: boolean;

    /** Control is disabled. */
    disabled?: boolean;

    /** Control disables other buttons if enabled. */
    disableOtherButtons?: boolean;

    /** Control disabled if other buttons is enabled. */
    disableByOtherButtons?: boolean;
  }

  type PANE =
    | 'mapPane'
    | 'tilePane'
    | 'overlayPane'
    | 'shadowPane'
    | 'markerPane'
    | 'tooltipPane'
    | 'popupPane'
    | string;

  interface GlobalOptions extends DrawModeOptions, EditModeOptions {
    /** Add the created layers to a layergroup instead to the map. */
    layerGroup?: L.Map | L.LayerGroup;

    /** Prioritize the order of snapping. Default: ['Marker','CircleMarker','Circle','Line','Polygon','Rectangle']. */
    snappingOrder?: SUPPORTED_SHAPES[];

    /** Defines in which panes the layers and helper vertices are created. Default: { vertexPane: 'markerPane', layerPane: 'overlayPane', markerPane: 'markerPane' } */
    panes?: { vertexPane?: PANE; layerPane?: PANE; markerPane?: PANE };

    /** Enable exiting active modes (draw, edit, drag, rotate, remove, cut) by pressing the Escape key. Default: false */
    exitModeOnEscape?: boolean;

    /** Enable finishing drawing shapes (Line, Polygon, Cut) by pressing the Enter key when enough vertices are placed. Default: false */
    finishOnEnter?: boolean;

    /** Let edit, drag and rotate mode be on at the same time, globally and per layer, instead of each turning the others off. Setting it to false affects only modes turned on afterwards. Default: false */
    combineModes?: boolean;
  }

  interface PMDrawMap {
    /** Enable Draw Mode with the passed shape. */
    enableDraw(shape: SUPPORTED_SHAPES, options?: DrawModeOptions): void;

    /** Disable all drawing */
    disableDraw(shape?: SUPPORTED_SHAPES): void;

    /** Finish the active drawing when it has enough geometry to create a valid layer. Returns true when a layer was finished. */
    finishDraw(): boolean;

    /** Draw */
    Draw: Draw;

    /** Returns true if global Draw Mode is enabled. false when disabled. */
    globalDrawModeEnabled(): boolean;

    /** Customize the style of the drawn layer. Only for L.Path layers. Shapes can be excluded with a ignoreShapes array or merged with the current style with merge: true in  optionsModifier. */
    setPathOptions(
      options: L.PathOptions | L.CircleMarkerOptions,
      optionsModifier?: {
        ignoreShapes?: SUPPORTED_SHAPES[];
        merge?: boolean;
      }
    ): void;

    /** Returns all Geoman layers on the map as array. Pass true to get a L.FeatureGroup. */
    getGeomanLayers(asFeatureGroup: true): L.FeatureGroup;
    getGeomanLayers(asFeatureGroup?: false): L.Layer[];

    /** Returns all Geoman draw layers on the map as array. Pass true to get a L.FeatureGroup. */
    getGeomanDrawLayers(asFeatureGroup: true): L.FeatureGroup;
    getGeomanDrawLayers(asFeatureGroup?: false): L.Layer[];
  }

  interface PMEditMap {
    /** Enables edit mode. The passed options are preserved, even when the mode is enabled via the Toolbar */
    enableGlobalEditMode(options?: EditModeOptions): void;

    /** Disables global edit mode. */
    disableGlobalEditMode(): void;

    /** Toggles global edit mode. */
    toggleGlobalEditMode(options?: EditModeOptions): void;

    /** Returns true if global edit mode is enabled. false when disabled. */
    globalEditModeEnabled(): boolean;
  }

  interface PMDragMap {
    /** Enables global drag mode. */
    enableGlobalDragMode(): void;

    /** Disables global drag mode. */
    disableGlobalDragMode(): void;

    /** Toggles global drag mode. */
    toggleGlobalDragMode(): void;

    /** Returns true if global drag mode is enabled. false when disabled. */
    globalDragModeEnabled(): boolean;
  }

  interface PMRemoveMap {
    /** Enables global removal mode. */
    enableGlobalRemovalMode(): void;

    /** Disables global removal mode. */
    disableGlobalRemovalMode(): void;

    /** Toggles global removal mode. */
    toggleGlobalRemovalMode(): void;

    /** Returns true if global removal mode is enabled. false when disabled. */
    globalRemovalModeEnabled(): boolean;
  }

  interface PMCutMap {
    /** Enables global cut mode. */
    enableGlobalCutMode(options?: CutModeOptions): void;

    /** Disables global cut mode. */
    disableGlobalCutMode(): void;

    /** Toggles global cut mode. */
    toggleGlobalCutMode(options?: CutModeOptions): void;

    /** Returns true if global cut mode is enabled. false when disabled. */
    globalCutModeEnabled(): boolean;
  }

  interface PMRotateMap {
    /** Enables global rotate mode. */
    enableGlobalRotateMode(): void;

    /** Disables global rotate mode. */
    disableGlobalRotateMode(): void;

    /** Toggles global rotate mode. */
    toggleGlobalRotateMode(): void;

    /** Returns true if global rotate mode is enabled. false when disabled. */
    globalRotateModeEnabled(): boolean;
  }

  interface PMRotateLayer {
    /** Enables rotate mode on the layer. */
    enableRotate(): void;

    /** Disables rotate mode on the layer. */
    disableRotate(): void;

    /** Returns if rotate mode is enabled for the layer. */
    rotateEnabled(): boolean;

    /** Rotates the layer by x degrees. */
    rotateLayer(degrees: number): void;

    /** Rotates the layer to x degrees. */
    rotateLayerToAngle(degrees: number): void;

    /** Returns the angle of the layer in degrees. */
    getAngle(): number;

    /** Set the initial angle of the layer in degrees. */
    setInitAngle(degrees: number): void;

    /** Returns the center of rotation. */
    getRotationCenter(): L.LatLng;

    /** Change the center of rotation. Pass null to use the shape's default center. */
    setRotationCenter(center: L.LatLng | null): void;
  }

  interface Draw {
    /** Array of available shapes. */
    getShapes(): SUPPORTED_SHAPES[];

    /** Returns the active shape. */
    getActiveShape(): SUPPORTED_SHAPES;

    /** Creates a new draw instance for custom controls. */
    createNewDrawInstance(name: string, jsClass: string): DrawShape;

    /** Access shape-specific draw instances (e.g., Draw.Line, Draw.Marker) */
    [key: string]: DrawShape | ((...args: any[]) => any);
  }

  interface DrawShape {
    /** Applies the styles (templineStyle, hintlineStyle, pathOptions, markerStyle) to the drawing layer. map.pm.Draw.Line.setStyle(options). */
    setStyle(options: L.PathOptions | L.CircleMarkerOptions): void;

    /** Set path options */
    setPathOptions(options: L.PathOptions | L.CircleMarkerOptions): void;

    /** Set options */
    setOptions(options: DrawModeOptions): void;

    /** Get options */
    getOptions(): DrawModeOptions;

    /** The current options for this draw shape */
    options?: DrawModeOptions;

    /** The toolbar button name associated with this draw instance */
    toolbarButtonName?: string;

    /** The shape identifier */
    _shape?: string;
  }

  interface CutModeOptions {
    allowSelfIntersection?: boolean;
  }

  type VertexValidationHandler = (e: {
    layer: L.Layer;
    marker: L.Marker;
    event: any;
  }) => boolean;

  interface EditModeOptions extends SnappingOptions {
    /** Allow self intersections (default:true). */
    allowSelfIntersection?: boolean;

    /** Allow self intersections (default:true). */
    allowSelfIntersectionEdit?: boolean;

    /** Disable the removal of markers via right click / vertices via removeVertexOn. (default:false). */
    preventMarkerRemoval?: boolean;

    /** If true, vertex removal that cause a layer to fall below their minimum required vertices will remove the entire layer. If false, these vertices can't be removed. Minimum vertices are 2 for Lines and 3 for Polygons (default:true). */
    removeLayerBelowMinVertexCount?: boolean;

    /** Defines which layers should dragged with this layer together. true syncs all layers in the same LayerGroup(s) or you pass an `Array` of layers to sync. (default:false). */
    syncLayersOnDrag?: L.Layer[] | boolean;

    /** Edit-Mode for the layer can disabled (`pm.enable()`). (default:true). */
    allowEditing?: boolean;

    /** Removing can be disabled for the layer. (default:true). */
    allowRemoval?: boolean;

    /** Layer can be prevented from cutting. (default:true). */
    allowCutting?: boolean;

    /** Layer can be prevented from rotation. (default:true). */
    allowRotation?: boolean;

    /** Dragging can be disabled for the layer. (default:true). */
    draggable?: boolean;

    /** Leaflet layer event to add a vertex to a Line or Polygon, like dblclick. (default:click). */
    addVertexOn?:
      | 'click'
      | 'dblclick'
      | 'pointerdown'
      | 'pointerover'
      | 'pointerout'
      | 'contextmenu';

    /** A function for validation if a vertex (of a Line / Polygon) is allowed to add. It passes a object with `[layer, marker, event}`. For example to check if the layer has a certain property or if the `Ctrl` key is pressed. (default:undefined). */
    addVertexValidation?: VertexValidationHandler;

    /** Leaflet layer event to remove a vertex from a Line or Polygon, like dblclick. (default:contextmenu). */
    removeVertexOn?:
      | 'click'
      | 'dblclick'
      | 'pointerdown'
      | 'pointerover'
      | 'pointerout'
      | 'contextmenu';

    /** A function for validation if a vertex (of a Line / Polygon) is allowed to remove. It passes a object with `[layer, marker, event}`. For example to check if the layer has a certain property or if the `Ctrl` key is pressed. */
    removeVertexValidation?: VertexValidationHandler;

    /** A function for validation if a vertex / helper-marker is allowed to move / drag. It passes a object with `[layer, marker, event}`. For example to check if the layer has a certain property or if the `Ctrl` key is pressed. */
    moveVertexValidation?: VertexValidationHandler;

    /** Shows only n markers closest to the cursor. Use -1 for no limit (default:-1). */
    limitMarkersToCount?: number;

    /** Hide the middle Markers in edit mode from Polyline and Polygon. */
    hideMiddleMarkers?: boolean;
  }

  interface TextOptions {
    /** Predefined text for Text-Layer. */
    text?: string;

    /** Directly after placing the Text-Layer text editing is activated. */
    focusAfterDraw?: boolean;

    /** The text layer is removed if no text is written. */
    removeIfEmpty?: boolean;

    /** Custom CSS Classes for Text-Layer. Separated by a space. */
    className?: string;
  }

  interface DrawModeOptions extends SnappingOptions {
    /** Require the last point of a shape to be snapped. (default: false). */
    requireSnapToFinish?: boolean;

    /** Enable finishing drawing shapes (Line, Polygon, Cut) by pressing the Enter key when enough vertices are placed. (default: false) */
    finishOnEnter?: boolean;

    /** Show helpful tooltips for your user (default:true). */
    tooltips?: boolean;

    /** Allow self intersections (default:true). */
    allowSelfIntersection?: boolean;

    /** Leaflet path options for the lines between drawn vertices/markers. (default:{color:'red'}). */
    templineStyle?: L.PathOptions | L.CircleMarkerOptions;

    /** Leaflet path options for the helper line between last drawn vertex and the cursor. (default:{color:'red',dashArray:[5,5]}). */
    hintlineStyle?: L.PathOptions | L.CircleMarkerOptions;

    /** Leaflet path options for the drawn layer (Only for L.Path layers). (default:null). */
    pathOptions?: L.PathOptions | L.CircleMarkerOptions;

    /** Leaflet marker options (only for drawing markers). (default:{draggable:true}). */
    markerStyle?: L.MarkerOptions;

    /** Show a marker at the cursor (default:true). */
    cursorMarker?: boolean;

    /** Leaflet layer event to finish the drawn shape (default:null). */
    finishOn?:
      | null
      | 'click'
      | 'dblclick'
      | 'pointerdown'
      | 'pointerover'
      | 'pointerout'
      | 'contextmenu'
      | 'snap';

    /** Hide the middle Markers in edit mode from Polyline and Polygon. (default:false). */
    hideMiddleMarkers?: boolean;

    /** Set the min radius of a Circle. (default:null). */
    minRadiusCircle?: number;

    /** Set the max radius of a Circle. (default:null). */
    maxRadiusCircle?: number;

    /** Set the min radius of a CircleMarker. (default:null). */
    minRadiusCircleMarker?: number;

    /** Set the max radius of a CircleMarker. (default:null). */
    maxRadiusCircleMarker?: number;

    /**
     * @deprecated Use resizeableCircleMarker instead
     */
    editable?: boolean;

    /** Enables radius editing while drawing a Circle (default:true). */
    resizeableCircle?: boolean;

    /** Enables radius editing while drawing a CircleMarker (default:false). */
    resizeableCircleMarker?: boolean;

    /** Markers and CircleMarkers are editable during the draw-session (you can drag them around immediately after drawing them) (default:true). */
    markerEditable?: boolean;

    /** Draw-Mode stays enabled after finishing a layer to immediately draw the next layer. Defaults to true for Markers and CircleMarkers and false for all other layers. */
    continueDrawing?: boolean;

    /** Angel of rectangle. */
    rectangleAngle?: number;

    /** Cut-Mode: Only the passed layers can be cut. Cutted layers are removed from the Array until no layers are left anymore and cutting is working on all layers again. (Default: []) */
    layersToCut?: L.Layer[];

    textOptions?: TextOptions;
  }

  interface SnappingOptions {
    /** Enable snapping to other layers vertices for precision drawing. Can be disabled by holding the ALT key (default:true). */
    snappable?: boolean;

    /** The distance to another vertex when a snap should happen (default:20). */
    snapDistance?: number;

    /** Allow snapping in the middle of two vertices (middleMarker)(default:false). */
    snapMiddle?: boolean;

    /** Allow snapping between two vertices. (default: true)*/
    snapSegment?: boolean;

    /** Allow snapping to vertices. (default: true)*/
    snapVertex?: boolean;
  }

  /**
   * PM toolbar options.
   */
  interface ToolbarOptions {
    /** Toolbar position. */
    position?: L.ControlPosition;

    /** The position of each block can be customized. If not set, the value from position is taken. */
    positions?: BlockPositions;

    /** Adds button to draw Markers (default:true) */
    drawMarker?: boolean;

    /** Adds button to draw CircleMarkers (default:true) */
    drawCircleMarker?: boolean;

    /** Adds button to draw Line (default:true) */
    drawPolyline?: boolean;

    /** Adds button to draw Rectangle (default:true) */
    drawRectangle?: boolean;

    /** Adds button to draw Polygon (default:true) */
    drawPolygon?: boolean;

    /** Adds button to draw Text (default:true) */
    drawText?: boolean;

    /** Adds button to draw Circle (default:true) */
    drawCircle?: boolean;

    /** Adds button to toggle edit mode for all layers (default:true) */
    editMode?: boolean;

    /** Adds button to toggle drag mode for all layers (default:true) */
    dragMode?: boolean;

    /** Adds button to cut a hole in a polygon or line (default:true) */
    cutPolygon?: boolean;

    /** Adds a button to remove layers (default:true) */
    removalMode?: boolean;

    /** Adds a button to rotate layers (default:true) */
    rotateMode?: boolean;

    /** All buttons will be displayed as one block Customize Controls (default:false) */
    oneBlock?: boolean;

    /** Shows all draw buttons / buttons in the draw block (default:true) */
    drawControls?: boolean;

    /** Shows all edit buttons / buttons in the edit block (default:true) */
    editControls?: boolean;

    /** Shows all buttons in the custom block (default:true) */
    customControls?: boolean;

    /** Shows all buttons in the options block (default:true) */
    optionsControls?: boolean;

    /** Adds custom button (default:true) */
    // The type of custom buttons are always boolean but TS needs the other types defined too.
    [key: string]: L.ControlPosition | BlockPositions | boolean | undefined;
  }

  /** the position of each block. */
  interface BlockPositions {
    /** Draw control position (default:''). '' also refers to this position. */
    draw?: L.ControlPosition;

    /** Edit control position (default:''). */
    edit?: L.ControlPosition;

    /** Custom control position (default:''). */
    custom?: L.ControlPosition;

    /** Options control position (default:''). */
    options?: L.ControlPosition;
  }

  interface PMEditLayer extends PMEditTextLayer {
    /** Enables edit mode. The passed options are preserved, even when the mode is enabled via the Toolbar */
    enable(options?: EditModeOptions): void;

    /** Sets layer options */
    setOptions(options?: EditModeOptions): void;

    /** Gets layer options */
    getOptions(): EditModeOptions;

    /** Disables edit mode. */
    disable(): void;

    /** Toggles edit mode. Passed options are preserved. */
    toggleEdit(options?: EditModeOptions): void;

    /** Returns true if edit mode is enabled. false when disabled. */
    enabled(): boolean;

    /** Returns true if Line or Polygon has a self intersection. */
    hasSelfIntersection(): boolean;

    /** Removes the layer with the same checks as GlobalRemovalMode. */
    remove(): void;
  }

  interface PMEditTextLayer {
    /** Activate text editing of Text-Layer. */
    focus(): void;

    /** Deactivate text editing of Text-Layer. */
    blur(): void;

    /** Is text editing active on Text-Layer. */
    hasFocus(): boolean;

    /** Returns the `<textarea>` DOM element of Text-Layer. */
    getElement(): HTMLElement;

    /** Set text on Text-Layer. */
    setText(text: string): void;

    /** Returns the text of Text-Layer. */
    getText(): string;
  }

  interface PMDragLayer {
    /** Enables dragging for the layer. */
    enableLayerDrag(): void;

    /** Disables dragging for the layer. */
    disableLayerDrag(): void;

    /** Returns if the layer is currently dragging. */
    dragging(): boolean;

    /** Returns if drag mode is enabled for the layer. */
    layerDragEnabled(): boolean;
  }

  interface PMLayer extends PMRotateLayer, PMEditLayer, PMDragLayer {
    /** Get shape of the layer. */
    getShape(): SUPPORTED_SHAPES;
  }

  interface PMLayerGroup {
    /** Enables edit mode for all child layers. The passed options are preserved, even when the mode is enabled via the Toolbar */
    enable(options?: EditModeOptions): void;

    /** Disable edit mode for all child layers.*/
    disable(): void;

    /** Returns if minimum one layer is enabled. */
    enabled(): boolean;

    /** Toggle enable / disable on all layers. */
    toggleEdit(options?: EditModeOptions): void;

    /** Returns the layers of the LayerGroup. `deep=true` return also the children of LayerGroup children. `filterGeoman=true` filter out layers that don't have Leaflet-Geoman or temporary stuff. `filterGroupsOut=true` does not return the LayerGroup layers self. (Default: `deep=false`,`filterGeoman=true`, `filterGroupsOut=true` ) */
    getLayers(
      deep?: boolean,
      filterGeoman?: boolean,
      filterGroupsOut?: boolean
    ): L.Layer[];

    /** Apply Leaflet-Geoman options to all children. The passed options are preserved, even when the mode is enabled via the Toolbar */
    setOptions(options?: EditModeOptions): void;

    /** Returns the options of the LayerGroup. */
    getOptions(): EditModeOptions;

    /** Returns if currently a layer in the LayerGroup is dragging. */
    dragging(): boolean;
  }

  namespace Utils {
    /**  Returns the translation of the passed path. path = json-string f.ex. tooltips.placeMarker */
    function getTranslation(path: string): string;

    /** Returns the middle LatLng between two LatLngs */
    function calcMiddleLatLng(
      map: L.Map,
      latlng1: L.LatLng,
      latlng2: L.LatLng
    ): L.LatLng;

    /** Returns all layers that are available for Geoman */
    function findLayers(map: L.Map): L.Layer[];

    /** Whether Geoman handles this layer: it has `pm`, is not a temporary Geoman layer, and is not excluded by `pmIgnore` / opt-in. */
    function isGeomanLayer(layer: L.Layer): boolean;

    /** Converts a circle into a polygon with default 60 sides. For CRS.Simple maps `withBearing` needs to be false */
    function circleToPolygon(
      circle: L.Circle,
      sides?: number,
      withBearing?: boolean
    ): L.Polygon;

    /** Converts a px-radius (CircleMarker) to meter-radius (Circle). The center LatLng is needed because the earth has different projections on different places. **/
    function pxRadiusToMeterRadius(
      radiusInPx: number,
      map: L.Map,
      center: L.LatLng
    ): number;
  }

  /**
   * DRAW MODE MAP EVENT HANDLERS
   */

  /** Base properties present on all PM event payloads. */
  export interface BaseEventPayload {
    /** The source that triggered the event (e.g. 'Draw', 'Edit', 'Global'). */
    source: string;
    /** Custom payload properties merged at fire time. */
    [key: string]: any;
  }

  export type GlobalDrawModeToggledEventHandler = (
    event: BaseEventPayload & {
      enabled: boolean;
      shape: PM.SUPPORTED_SHAPES;
      map: L.Map;
    }
  ) => void;
  export type DrawStartEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      workingLayer: L.Layer;
    }
  ) => void;
  export type DrawEndEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type CreateEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      layer: L.Layer;
    }
  ) => void;

  /**
   * DRAW MODE LAYER EVENT HANDLERS
   */

  export type VertexAddedEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      workingLayer: L.Layer;
      marker: L.Marker;
      latlng: L.LatLng;
    }
  ) => void;
  export type SnapEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      distance: number;
      layer: L.Layer;
      workingLayer: L.Layer;
      marker: L.Marker;
      layerInteractedWith: L.Layer;
      segement: any;
      snapLatLng: L.LatLng;
    }
  ) => void;
  export type CenterPlacedEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      workingLayer: L.Layer;
      latlng: L.LatLng;
    }
  ) => void;

  /**
   * EDIT MODE LAYER EVENT HANDLERS
   */

  export type EditEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      layer: L.Layer;
    }
  ) => void;
  export type UpdateEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      layer: L.Layer;
    }
  ) => void;
  export type EnableEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      layer: L.Layer;
    }
  ) => void;
  export type DisableEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      layer: L.Layer;
    }
  ) => void;
  export type VertexAddedEventHandler2 = (
    e: BaseEventPayload & {
      layer: L.Layer;
      indexPath: number[];
      latlng: L.LatLng;
      marker: L.Marker;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type VertexRemovedEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      indexPath: number[];
      marker: L.Marker;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type VertexClickEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      /** Path of the vertex in the layer's latlngs; absent for Circle and CircleMarker. */
      indexPath?: number[];
      markerEvent: any;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type MarkerDragStartEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      /** Path of the vertex in the layer's latlngs; absent for Circle and CircleMarker. */
      indexPath?: number[];
      markerEvent: any;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type MarkerDragEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      /** Path of the vertex in the layer's latlngs; absent for Circle and CircleMarker. */
      indexPath?: number[];
      markerEvent: any;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type MarkerDragEndEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      /** Path of the vertex in the layer's latlngs; absent for Circle and CircleMarker. */
      indexPath?: number[];
      markerEvent: any;
      shape: PM.SUPPORTED_SHAPES;
      intersectionReset: boolean;
    }
  ) => void;
  export type LayerResetEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      /** Path of the vertex in the layer's latlngs; absent for Circle and CircleMarker. */
      indexPath?: number[];
      markerEvent: any;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type IntersectEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      layer: L.Layer;
      intersection: L.LatLng;
    }
  ) => void;
  export type ChangeEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      layer: L.Layer;
      latlngs: L.LatLng | L.LatLng[];
    }
  ) => void;
  export type TextChangeEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      layer: L.Layer;
      text: string;
    }
  ) => void;
  export type TextFocusEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      layer: L.Layer;
    }
  ) => void;
  export type TextBlurEventHandler = (
    e: BaseEventPayload & {
      shape: PM.SUPPORTED_SHAPES;
      layer: L.Layer;
    }
  ) => void;

  /**
   * EDIT MODE MAP EVENT HANDLERS
   */
  export type GlobalEditModeToggledEventHandler = (
    event: BaseEventPayload & {
      enabled: boolean;
      map: L.Map;
    }
  ) => void;

  /**
   * DRAG MODE MAP EVENT HANDLERS
   */
  export type GlobalDragModeToggledEventHandler = (
    event: BaseEventPayload & {
      enabled: boolean;
      map: L.Map;
    }
  ) => void;

  /**
   * DRAG MODE LAYER EVENT HANDLERS
   */
  export type DragStartEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type DragEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      containerPoint: any;
      latlng: L.LatLng;
      layerPoint: L.Point;
      originalEvent: any;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type DragEndEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type DragEnableEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type DragDisableEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;

  /**
   * REMOVE MODE LAYER EVENT HANDLERS
   */

  export type RemoveEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;

  /**
   * REMOVE MODE MAP EVENT HANDLERS
   */
  export type GlobalRemovalModeToggledEventHandler = (
    e: BaseEventPayload & {
      enabled: boolean;
      map: L.Map;
    }
  ) => void;

  /**
   * CUT MODE MAP EVENT HANDLERS
   */
  export type GlobalCutModeToggledEventHandler = (
    e: BaseEventPayload & {
      enabled: boolean;
      map: L.Map;
    }
  ) => void;
  export type CutEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      originalLayer: L.Layer;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;

  /**
   * ROTATE MODE LAYER EVENT HANDLERS
   */
  export type RotateEnableEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      helpLayer: L.Layer;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type RotateDisableEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      shape: PM.SUPPORTED_SHAPES;
    }
  ) => void;
  export type RotateStartEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      helpLayer: L.Layer;
      startAngle: number;
      originLatLngs: L.LatLng[];
    }
  ) => void;
  export type RotateEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      helpLayer: L.Layer;
      startAngle: number;
      angle: number;
      angleDiff: number;
      oldLatLngs: L.LatLng[];
      newLatLngs: L.LatLng[];
    }
  ) => void;
  export type RotateEndEventHandler = (
    e: BaseEventPayload & {
      layer: L.Layer;
      helpLayer: L.Layer;
      startAngle: number;
      angle: number;
      originLatLngs: L.LatLng[];
      newLatLngs: L.LatLng[];
    }
  ) => void;

  /**
   * ROTATE MODE MAP EVENT HANDLERS
   */
  export type GlobalRotateModeToggledEventHandler = (
    e: BaseEventPayload & {
      enabled: boolean;
      map: L.Map;
    }
  ) => void;

  /**
   * TRANSLATION EVENT HANDLERS
   */
  export type LangChangeEventHandler = (
    e: BaseEventPayload & {
      activeLang: string;
      oldLang: string;
      fallback: string;
      translations: PM.Translations;
    }
  ) => void;

  /**
   * CONTROL MAP EVENT HANDLERS
   */
  export type ButtonClickEventHandler = (
    e: BaseEventPayload & {
      btnName: string;
      button: PM.Button;
    }
  ) => void;
  export type ActionClickEventHandler = (
    e: BaseEventPayload & {
      text: string;
      action: string;
      btnName: string;
      button: PM.Button;
    }
  ) => void;

  /**
   * KEYBOARD EVENT HANDLERS
   */
  export type KeyboardKeyEventHandler = (
    e: BaseEventPayload & {
      focusOn: 'document' | 'map';
      eventType: 'keydown' | 'keyup';
      event: any;
    }
  ) => void;

  /**
   * GLOBAL OPTIONS CHANGED EVENT HANDLERS
   */
  export type GlobalOptionsChangedEventHandler = (
    e: BaseEventPayload & { event: any }
  ) => void;

  /**
   * ERROR MAP EVENT HANDLERS
   */
  export type ErrorEventHandler = (
    e: BaseEventPayload & { message: string; source: string; payload: any }
  ) => void;
}

/** The Leaflet-Geoman toolbar button control (`L.Control.PMButton` in the script build). */
export declare class PMButton extends L.Control {
  constructor(
    options: Partial<PM.CustomControlOptions> & { position?: L.ControlPosition }
  );
  onCreate(): void;
  /** Toggles the button; pass a boolean to set the state. Returns the new state. */
  toggle(e?: boolean | Event): boolean;
  toggled(): boolean | undefined;
  getText(): string | undefined;
  getIconUrl(): string | undefined;
  enable(): void;
  disable(): void;
  destroy(): void;
}
