// Turning `snappable` off while a layer is in edit mode stops its snapping.
describe('snappable off during edit mode', () => {
  const mapSelector = '#map';
  type Win = Cypress.AUTWindow;
  const ll = (win: Win, x: number, y: number) =>
    win.map.containerPointToLatLng([x, y]);

  // The snap target: a triangle vertex at (310, 312). A drag ends at
  // (307, 309), about 4 px from it.
  const target = (win: Win) => ll(win, 310, 312);
  const pointerEnd = (win: Win) => ll(win, 307, 309);

  type Shape = {
    // adds the layer with the point to drag at (300, 300)
    add: (win: Win) => L.Layer;
    // the dragged point after the drag
    dragged: (layer: any, win: Win) => L.LatLng;
    // where the press starts, when not at (300, 300)
    from?: [number, number];
  };
  const nearest = (points: L.LatLng[], win: Win) =>
    points.reduce((a, b) =>
      a.distanceTo(pointerEnd(win)) <= b.distanceTo(pointerEnd(win)) ? a : b
    );
  const shapes: Record<string, Shape> = {
    Polygon: {
      add: (win) =>
        new win.L.Polygon([
          ll(win, 200, 200),
          ll(win, 300, 200),
          ll(win, 300, 300),
          ll(win, 200, 300),
        ]),
      dragged: (layer, win) => nearest(layer.getLatLngs()[0], win),
    },
    Line: {
      add: (win) => new win.L.Polyline([ll(win, 200, 200), ll(win, 300, 300)]),
      dragged: (layer, win) => nearest(layer.getLatLngs(), win),
    },
    Rectangle: {
      add: (win) => new win.L.Rectangle([ll(win, 200, 200), ll(win, 300, 300)]),
      dragged: (layer, win) => nearest(layer.getLatLngs()[0], win),
    },
    Circle: {
      // the center marker
      add: (win) => new win.L.Circle(ll(win, 300, 300), { radius: 500 }),
      dragged: (layer) => layer.getLatLng(),
    },
    CircleMarker: {
      add: (win) => new win.L.CircleMarker(ll(win, 300, 300)),
      dragged: (layer) => layer.getLatLng(),
    },
    Marker: {
      add: (win) => new win.L.Marker(ll(win, 300, 300)),
      dragged: (layer) => layer.getLatLng(),
      // inside the icon, which sits above its point
      from: [300, 290],
    },
  };

  function setup(win: Win, shape: Shape) {
    new win.L.Polygon([
      ll(win, 310, 312),
      ll(win, 420, 312),
      ll(win, 420, 420),
    ]).addTo(win.map);
    const layer = shape.add(win).addTo(win.map) as any;
    layer.pm.enable();
    expect(layer.pm.options.snappable).to.eq(true);
    const snaps = { count: 0 };
    layer.on('pm:snap', () => (snaps.count += 1));
    return { layer, snaps };
  }

  function drag(shape: Shape) {
    const [x, y] = shape.from ?? [300, 300];
    cy.get(mapSelector)
      .trigger('pointerdown', x, y, { which: 1 })
      .trigger('pointermove', x + 4, y + 5, { which: 1 })
      .trigger('pointermove', x + 7, y + 9, { which: 1 })
      .trigger('pointerup', x + 7, y + 9, { which: 1 });
  }

  function expectAt(
    point: L.LatLng,
    expected: L.LatLng,
    win: Win,
    label: string
  ) {
    const p = win.map.latLngToContainerPoint(point);
    const e = win.map.latLngToContainerPoint(expected);
    expect(p.distanceTo(e), label).to.be.lessThan(0.5);
  }

  const off: [string, (win: Win, layer: any) => void][] = [
    [
      'setGlobalOptions',
      (win) => {
        win.map.pm.setGlobalOptions({ snappable: false });
      },
    ],
    [
      'enable({ snappable: false })',
      (win, layer) => {
        layer.pm.enable({ snappable: false });
      },
    ],
  ];

  Object.entries(shapes).forEach(([name, shape]) => {
    off.forEach(([how, turnOff]) => {
      it(`${name}: does not snap after ${how}`, () => {
        let snaps = { count: 0 };
        cy.window().then((w) => {
          const win = w as Win;
          const s = setup(win, shape);
          snaps = s.snaps;
          turnOff(win, s.layer);
          expect(s.layer.pm.options.snappable).to.eq(false);
        });
        drag(shape);
        cy.window().then((w) => {
          const win = w as Win;
          const layer = win.map.pm.getGeomanLayers()[1] as any;
          expectAt(
            shape.dragged(layer, win),
            pointerEnd(win),
            win,
            'at pointer'
          );
          expect(snaps.count, 'pm:snap').to.eq(0);
        });
      });
    });

    // the same drag with no options change, for the count to compare to
    const baseline = { snaps: -1 };
    [
      ['no options change', () => {}],
      [
        'snappable is turned off and back on',
        (win: Win) => {
          win.map.pm.setGlobalOptions({ snappable: false });
          win.map.pm.setGlobalOptions({ snappable: true });
        },
      ],
    ].forEach(([how, toggle]: any) => {
      it(`${name}: snaps after ${how}, with pm:snap as often as before`, () => {
        let snaps = { count: 0 };
        cy.window().then((w) => {
          const win = w as Win;
          const s = setup(win, shape);
          snaps = s.snaps;
          toggle(win);
        });
        drag(shape);
        cy.window().then((w) => {
          const win = w as Win;
          const layer = win.map.pm.getGeomanLayers()[1] as any;
          expectAt(shape.dragged(layer, win), target(win), win, 'at target');
          if (baseline.snaps < 0) {
            expect(snaps.count, 'pm:snap').to.be.greaterThan(0);
            baseline.snaps = snaps.count;
          } else {
            expect(snaps.count, 'pm:snap').to.eq(baseline.snaps);
          }
        });
      });
    });
  });
});
