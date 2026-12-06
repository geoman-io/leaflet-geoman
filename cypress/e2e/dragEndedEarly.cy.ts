// A drag of a vertex, corner, radius or rotate handle that ends because edit
// mode is turned off or the layer is removed. Since Leaflet 2.0.0-beta.6 a
// marker removed during its drag fires dragend, so the drag ends as a release
// would: the move is reported, or reset when it is not allowed. On beta.4 and
// beta.5 only pm:disable fires and the layer keeps the dragged position.
type Win = Cypress.AUTWindow;
type XY = [number, number];

function pointer(win: Win, type: string, [x, y]: XY) {
  const rect = win.map.getContainer().getBoundingClientRect();
  return new win.PointerEvent(type, {
    clientX: rect.left + x,
    clientY: rect.top + y,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    pointerId: 1,
    isPrimary: true,
    bubbles: true,
    cancelable: true,
  });
}

// Presses the handle at `from` and moves it to `to` without releasing
function dragWithoutRelease(win: Win, from: XY, to: XY) {
  const rect = win.map.getContainer().getBoundingClientRect();
  const handle = win.document.elementFromPoint(
    rect.left + from[0],
    rect.top + from[1]
  )!;
  expect(handle.classList.contains('marker-icon'), 'a handle').to.eq(true);
  handle.dispatchEvent(pointer(win, 'pointerdown', from));
  const c = win.map.getContainer();
  for (let i = 1; i <= 4; i += 1) {
    c.dispatchEvent(
      pointer(win, 'pointermove', [
        from[0] + ((to[0] - from[0]) * i) / 4,
        from[1] + ((to[1] - from[1]) * i) / 4,
      ])
    );
  }
}

const ll = (win: Win, p: XY) => win.map.containerPointToLatLng(p);
const square = (win: Win) =>
  (
    [
      [200, 200],
      [300, 200],
      [300, 300],
      [200, 300],
    ] as XY[]
  ).map((p) => ll(win, p));
const vetoVertexMoves = (win: Win) =>
  win.map.pm.unstable_validators.push(
    (c: { action: string }) => c.action !== 'edit:vertexmove'
  );
const state = (layer: any) =>
  JSON.stringify(layer.getLatLngs?.() ?? layer.getRadius());
const handleIcons = (win: Win) =>
  win.document.querySelectorAll('.marker-icon').length;

const kept = ['pm:markerdragend', 'pm:edit', 'pm:update'];
const reset = ['pm:markerdragend', 'pm:layerreset'];

type Case = {
  name: string;
  make: (win: Win) => L.Layer;
  enable: (win: Win, layer: any) => void;
  from: XY;
  to: XY;
  // what the ended drag fires between pm:markerdragstart and pm:disable
  fires: string[];
};

const cases: Case[] = [
  {
    name: 'Polygon vertex',
    make: (win) => new win.L.Polygon(square(win)),
    enable: (_, layer) => layer.pm.enable(),
    from: [300, 300],
    to: [340, 340],
    fires: kept,
  },
  {
    name: 'Polygon vertex dragged into a self-intersection',
    make: (win) => new win.L.Polygon(square(win)),
    enable: (_, layer) => layer.pm.enable({ allowSelfIntersection: false }),
    from: [300, 200],
    to: [150, 250],
    fires: reset,
  },
  {
    name: 'Line vertex dragged into a self-intersection',
    make: (win) => new win.L.Polyline(square(win)),
    enable: (_, layer) => layer.pm.enable({ allowSelfIntersection: false }),
    from: [200, 300],
    to: [250, 150],
    fires: reset,
  },
  {
    name: 'Polygon vertex, move vetoed by a validator',
    make: (win) => new win.L.Polygon(square(win)),
    enable: (win, layer) => {
      vetoVertexMoves(win);
      layer.pm.enable();
    },
    from: [300, 300],
    to: [340, 340],
    fires: reset,
  },
  {
    name: 'Rectangle corner, move vetoed by a validator',
    make: (win) =>
      new win.L.Rectangle([ll(win, [200, 200]), ll(win, [300, 300])]),
    enable: (win, layer) => {
      vetoVertexMoves(win);
      layer.pm.enable();
    },
    from: [300, 300],
    to: [340, 340],
    fires: reset,
  },
  {
    name: 'Circle radius, move vetoed by a validator',
    make: (win) =>
      new win.L.Circle(ll(win, [250, 250]), {
        radius: ll(win, [250, 250]).distanceTo(ll(win, [300, 250])),
      }),
    enable: (win, layer) => {
      vetoVertexMoves(win);
      layer.pm.enable();
    },
    from: [300, 250],
    to: [340, 250],
    fires: reset,
  },
];

const actions: [string, (layer: any) => void][] = [
  ['layer.pm.disable()', (layer) => layer.pm.disable()],
  ['layer.remove()', (layer) => layer.remove()],
];

describe('a handle drag ended by turning edit mode off or removing the layer', () => {
  cases.forEach((c) => {
    actions.forEach(([how, end]) => {
      it(`${c.name}: ${how}`, () => {
        cy.window().then((w) => {
          const win = w as Win;
          const layer: any = c.make(win).addTo(win.map);
          const before = state(layer);
          c.enable(win, layer);
          const events: string[] = [];
          [
            'pm:markerdragstart',
            'pm:markerdragend',
            'pm:edit',
            'pm:update',
            'pm:layerreset',
            'pm:disable',
          ].forEach((t) => layer.on(t, () => events.push(t)));

          dragWithoutRelease(win, c.from, c.to);
          expect(events).to.deep.eq(['pm:markerdragstart']);
          expect(state(layer), 'dragged').not.to.eq(before);

          end(layer);
          expect(events).to.deep.eq([
            'pm:markerdragstart',
            ...c.fires,
            'pm:disable',
          ]);
          expect(state(layer) === before, 'reset').to.eq(c.fires === reset);
          expect(layer.pm.enabled()).to.eq(false);
          expect(handleIcons(win), 'handles left on the map').to.eq(0);

          win.map.getContainer().dispatchEvent(pointer(win, 'pointerup', c.to));
          expect(events).to.have.length(c.fires.length + 2);
        });
      });
    });
  });

  const rotateActions: [string, (layer: any) => void][] = [
    ['layer.pm.disableRotate()', (layer) => layer.pm.disableRotate()],
    ['layer.remove()', (layer) => layer.remove()],
  ];
  rotateActions.forEach(([how, end]) => {
    it(`Polygon rotate handle: ${how}`, () => {
      cy.window().then((w) => {
        const win = w as Win;
        const layer: any = new win.L.Polygon(square(win)).addTo(win.map);
        const before = state(layer);
        layer.pm.enableRotate();
        const events: string[] = [];
        [
          'pm:rotatestart',
          'pm:rotateend',
          'pm:edit',
          'pm:update',
          'pm:rotatedisable',
        ].forEach((t) => layer.on(t, () => events.push(t)));
        const p = win.map.latLngToContainerPoint(
          layer.pm._rotatePoly.pm._rotateHandle.getLatLng()
        );

        dragWithoutRelease(win, [p.x, p.y], [p.x + 60, p.y + 30]);
        expect(events).to.deep.eq(['pm:rotatestart']);

        end(layer);
        expect(events).to.deep.eq([
          'pm:rotatestart',
          'pm:rotateend',
          'pm:edit',
          'pm:update',
          'pm:rotatedisable',
        ]);
        expect(state(layer), 'rotated').not.to.eq(before);
        expect(layer.pm.rotateEnabled()).to.eq(false);
        expect(handleIcons(win), 'handles left on the map').to.eq(0);
      });
    });
  });
});
