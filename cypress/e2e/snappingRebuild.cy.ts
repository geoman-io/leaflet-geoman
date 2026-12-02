// Edits that rebuild a line's or polygon's vertex markers keep them snapping.
describe('snapping after edits that rebuild the vertex markers', () => {
  const mapSelector = '#map';
  type Win = Cypress.AUTWindow;
  type XY = [number, number];
  const ll = (win: Win, [x, y]: XY) => win.map.containerPointToLatLng([x, y]);
  // pm:snap on the edited layer, per test
  const snaps = { count: 0 };
  beforeEach(() => {
    snaps.count = 0;
  });

  // The snap target is a triangle vertex 4 px right and 6 px down of the
  // vertex that is dragged; the drag ends about 4 px from it.
  function setup(win: Win, ring: XY[] | XY[][], target: XY, options = {}) {
    const [tx, ty] = target;
    new win.L.Polygon([
      ll(win, target),
      ll(win, [tx + 110, ty]),
      ll(win, [tx + 110, ty + 108]),
    ]).addTo(win.map);
    const rings = (Array.isArray(ring[0][0]) ? ring : [ring]) as XY[][];
    const layer = new win.L.Polygon(
      rings.map((r) => r.map((p) => ll(win, p)))
    ).addTo(win.map) as any;
    layer.pm.enable({ snappable: true, ...options });
    layer.on('pm:snap', () => (snaps.count += 1));
    return { layer, snaps };
  }

  // drags the vertex at `from` to 3 px left and 3 px up of `target`
  function dragTo(from: XY, target: XY) {
    const [x, y] = from;
    const [tx, ty] = target;
    cy.get(mapSelector)
      .trigger('pointerdown', x, y, { which: 1 })
      .trigger('pointermove', x + 2, y + 3, { which: 1 })
      .trigger('pointermove', tx - 3, ty - 3, { which: 1 })
      .trigger('pointerup', tx - 3, ty - 3, { which: 1 });
  }

  // the layer's vertex nearest the target is on it, and pm:snap fired
  function expectSnapped(target: XY, snaps: { count: number }) {
    cy.window().then((w) => {
      const win = w as Win;
      const layer = win.map.pm.getGeomanLayers()[1] as L.Polygon;
      const t = win.map.latLngToContainerPoint(ll(win, target));
      const nearest = Math.min(
        ...(layer.getLatLngs().flat(2) as L.LatLng[]).map((p) =>
          win.map.latLngToContainerPoint(p).distanceTo(t)
        )
      );
      expect(nearest, 'px from the target').to.be.lessThan(0.5);
      expect(snaps.count, 'pm:snap').to.be.greaterThan(0);
    });
  }

  // each vertex marker has the snapping handlers once
  function expectBoundOnce(layer: any, times: 0 | 1 = 1) {
    const count = (m: any, type: string, fn: unknown) =>
      (m._events?.[type] ?? []).filter((l: any) => l.fn === fn).length;
    (layer.pm._markers.flat(Infinity) as any[]).forEach((m) => {
      expect(count(m, 'drag', layer.pm._handleSnapping), 'drag').to.eq(times);
    });
    // dragend → _cleanupSnapping stays bound when snappable is off (#1762)
    (layer.pm._markers.flat(Infinity) as any[]).forEach((m) => {
      expect(
        count(m, 'dragend', layer.pm._cleanupSnapping),
        'dragend'
      ).to.be.at.most(1);
    });
  }

  // a square with a vertex in the middle of its top edge
  const square: XY[] = [
    [200, 200],
    [250, 200],
    [300, 200],
    [300, 300],
    [200, 300],
  ];
  const squareTarget: XY = [304, 306];

  it('snaps with no edit before the drag (control, passes on the base)', () => {
    cy.window().then((w) => {
      setup(w as Win, square, squareTarget);
    });
    dragTo([300, 300], squareTarget);
    expectSnapped(squareTarget, snaps);
  });

  it('snaps after a vertex removal (control, passes on the base)', () => {
    cy.window().then((w) => {
      setup(w as Win, square, squareTarget);
    });
    cy.get(mapSelector).rightclick(250, 200);
    cy.window().then((w) => {
      const layer = (w as Win).map.pm.getGeomanLayers()[1] as L.Polygon;
      expect((layer.getLatLngs()[0] as L.LatLng[]).length).to.eq(4);
    });
    dragTo([300, 300], squareTarget);
    expectSnapped(squareTarget, snaps);
  });

  it('snaps after a validator vetoed a vertex removal', () => {
    cy.window().then((w) => {
      const win = w as Win;
      win.map.pm.unstable_validators.push(
        (c) => c.action !== 'edit:vertexremove'
      );
      setup(win, square, squareTarget);
    });
    cy.get(mapSelector).rightclick(250, 200);
    cy.window().then((w) => {
      const layer = (w as Win).map.pm.getGeomanLayers()[1] as L.Polygon;
      expect((layer.getLatLngs()[0] as L.LatLng[]).length, 'reset').to.eq(5);
    });
    dragTo([300, 300], squareTarget);
    expectSnapped(squareTarget, snaps);
  });

  it('snaps after a vertex removal reset for a self-intersection', () => {
    // removing (250, 350) joins (200, 250) and (300, 250), which crosses
    // the edge from (300, 200) to (250, 300)
    const ring: XY[] = [
      [200, 250],
      [250, 350],
      [300, 250],
      [300, 200],
      [250, 300],
    ];
    const target: XY = [304, 206];
    let resets = 0;
    cy.window().then((w) => {
      const s = setup(w as Win, ring, target, { allowSelfIntersection: false });
      s.layer.on('pm:layerreset', () => (resets += 1));
    });
    cy.get(mapSelector).rightclick(250, 350);
    cy.window().then((w) => {
      const layer = (w as Win).map.pm.getGeomanLayers()[1] as L.Polygon;
      expect((layer.getLatLngs()[0] as L.LatLng[]).length, 'reset').to.eq(5);
      expect(resets, 'pm:layerreset').to.eq(1);
    });
    dragTo([300, 200], target);
    expectSnapped(target, snaps);
  });

  it("snaps after a hole's ring is removed", () => {
    const rings: XY[][] = [
      [
        [200, 200],
        [300, 200],
        [300, 300],
        [200, 300],
      ],
      [
        [230, 230],
        [270, 230],
        [250, 270],
      ],
    ];
    cy.window().then((w) => {
      setup(w as Win, rings, squareTarget);
    });
    cy.get(mapSelector).rightclick(230, 230);
    cy.window().then((w) => {
      const layer = (w as Win).map.pm.getGeomanLayers()[1] as L.Polygon;
      expect(layer.getLatLngs(), 'rings').to.have.length(1);
    });
    dragTo([300, 300], squareTarget);
    expectSnapped(squareTarget, snaps);
  });

  it('snaps after a drag that allowSelfIntersectionEdit reset', () => {
    // a bowtie, where (200, 200)-(300, 300) crosses (300, 200)-(200, 300),
    // and (150, 250), whose edges cross nothing, so it may not be dragged
    const ring: XY[] = [
      [200, 200],
      [300, 300],
      [300, 200],
      [200, 300],
      [150, 250],
    ];
    cy.window().then((w) => {
      setup(w as Win, ring, squareTarget, {
        allowSelfIntersection: false,
        allowSelfIntersectionEdit: true,
      });
    });
    // the reset rebuilds the markers on the first move
    cy.get(mapSelector)
      .trigger('pointerdown', 150, 250, { which: 1 })
      .trigger('pointermove', 160, 255, { which: 1 })
      .trigger('pointerup', 160, 255, { which: 1 });
    cy.window().then((w) => {
      const win = w as Win;
      const layer = win.map.pm.getGeomanLayers()[1] as L.Polygon;
      const p = win.map.latLngToContainerPoint(
        (layer.getLatLngs()[0] as L.LatLng[])[4]
      );
      expect([Math.round(p.x), Math.round(p.y)], 'reset').to.deep.eq([
        150, 250,
      ]);
    });
    // (300, 300) is on a crossing edge, so it may be dragged
    dragTo([300, 300], squareTarget);
    expectSnapped(squareTarget, snaps);
  });

  it('binds the snapping handlers once after several rebuilds in a row', () => {
    const rings: XY[][] = [
      square,
      [
        [230, 230],
        [270, 230],
        [250, 270],
      ],
    ];
    let veto = true;
    cy.window().then((w) => {
      const win = w as Win;
      win.map.pm.unstable_validators.push(
        (c) => !(veto && c.action === 'edit:vertexremove')
      );
      setup(win, rings, squareTarget);
    });
    cy.get(mapSelector).rightclick(250, 200).rightclick(250, 200);
    cy.window().then(() => {
      veto = false;
    });
    cy.get(mapSelector).rightclick(230, 230);
    cy.window().then((w) => {
      const win = w as Win;
      const layer = win.map.pm.getGeomanLayers()[1] as any;
      expect(layer.getLatLngs(), 'rings').to.have.length(1);
      expectBoundOnce(layer);
    });
    dragTo([300, 300], squareTarget);
    expectSnapped(squareTarget, snaps);
  });

  it('binds no snapping after a vetoed removal with snappable off', () => {
    cy.window().then((w) => {
      const win = w as Win;
      win.map.pm.unstable_validators.push(
        (c) => c.action !== 'edit:vertexremove'
      );
      setup(win, square, squareTarget, { snappable: false });
    });
    cy.get(mapSelector).rightclick(250, 200);
    cy.window().then((w) => {
      expectBoundOnce((w as Win).map.pm.getGeomanLayers()[1], 0);
    });
    dragTo([300, 300], squareTarget);
    cy.window().then((w) => {
      const win = w as Win;
      const layer = win.map.pm.getGeomanLayers()[1] as L.Polygon;
      const end = win.map.latLngToContainerPoint(
        ll(win, [squareTarget[0] - 3, squareTarget[1] - 3])
      );
      const nearest = Math.min(
        ...(layer.getLatLngs().flat(2) as L.LatLng[]).map((p) =>
          win.map.latLngToContainerPoint(p).distanceTo(end)
        )
      );
      expect(nearest, 'px from the pointer').to.be.lessThan(0.5);
      expect(snaps.count, 'pm:snap').to.eq(0);
    });
  });
});
