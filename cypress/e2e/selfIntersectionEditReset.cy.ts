// With allowSelfIntersection: false and allowSelfIntersectionEdit: true, a
// vertex of a self-intersecting layer whose edges cross nothing may not be
// dragged: the first move resets the layer. That reset ends the drag.
describe('allowSelfIntersectionEdit reset during a drag', () => {
  const mapSelector = '#map';
  type Win = Cypress.AUTWindow;
  type XY = [number, number];
  const ll = (win: Win, [x, y]: XY) => win.map.containerPointToLatLng([x, y]);

  const types = [
    'pm:markerdragstart',
    'pm:markerdragend',
    'pm:edit',
    'pm:layerreset',
  ];
  const removeListeners = (win: Win) =>
    ((win.map as any)._events?.layerremove ?? []).length;

  const cases: [string, (win: Win) => L.Layer, XY][] = [
    [
      'Polygon',
      // (100,100)-(300,300) crosses (300,100)-(100,300); the edges of
      // (350,300) cross nothing
      (win) =>
        new win.L.Polygon(
          (
            [
              [100, 100],
              [300, 300],
              [350, 300],
              [350, 100],
              [300, 100],
              [100, 300],
            ] as XY[]
          ).map((p) => ll(win, p))
        ),
      [350, 300],
    ],
    [
      'Line',
      // (100,100)-(300,300) crosses (300,100)-(100,300); the edges of
      // (60,350) cross nothing
      (win) =>
        new win.L.Polyline(
          (
            [
              [100, 100],
              [300, 300],
              [300, 100],
              [100, 300],
              [60, 350],
              [20, 300],
            ] as XY[]
          ).map((p) => ll(win, p))
        ),
      [60, 350],
    ],
  ];

  cases.forEach(([name, make, [x, y]]) => {
    it(`${name}: ends the drag with one pm:markerdragend and pm:layerreset, and no snapping left`, () => {
      const events: { type: string; e: any }[] = [];
      let before = '';
      let listenersBefore = -1;
      let layer: any;
      cy.window().then((w) => {
        const win = w as Win;
        layer = make(win).addTo(win.map);
        layer.pm.enable({
          allowSelfIntersection: false,
          allowSelfIntersectionEdit: true,
          snappable: true,
        });
        expect(layer.pm.hasSelfIntersection()).to.eq(true);
        types.forEach((type) =>
          layer.on(type, (e: any) => events.push({ type, e }))
        );
        before = JSON.stringify(layer.getLatLngs());
        listenersBefore = removeListeners(win);
      });
      cy.get(mapSelector)
        .trigger('pointerdown', x, y, { which: 1 })
        .trigger('pointermove', x + 10, y, { which: 1 })
        .trigger('pointermove', x + 20, y, { which: 1 })
        .trigger('pointermove', x + 30, y, { which: 1 })
        .trigger('pointerup', x + 30, y, { which: 1 });
      cy.window().then((w) => {
        const win = w as Win;
        expect(JSON.stringify(layer.getLatLngs()), 'reset').to.eq(before);
        expect(
          events.map((v) => v.type),
          'events'
        ).to.deep.eq([
          'pm:markerdragstart',
          'pm:markerdragend',
          'pm:layerreset',
        ]);
        const end = events[1].e;
        expect(end.intersectionReset, 'intersectionReset').to.eq(true);
        const start = events[0].e;
        expect(end.indexPath, 'indexPath').to.deep.eq(start.indexPath);
        expect(events[2].e.indexPath).to.deep.eq(start.indexPath);
        expect(layer.pm._preventRenderMarkers, 'marker rendering').to.eq(false);
        expect(layer.pm._snapList, '_snapList').to.eq(undefined);
        expect(removeListeners(win), 'layerremove listeners').to.eq(
          listenersBefore
        );
        // turning edit mode off straight after leaves none either
        layer.pm.disable();
        layer.pm.enable();
        layer.pm.disable();
        expect(removeListeners(win), 'after disable').to.eq(listenersBefore);
      });
    });

    it(`${name}: a vertex marker moved after the reset behaves as before any drag`, () => {
      const moveTypes = [
        ...types,
        'pm:change',
        'pm:markerdrag',
        'pm:intersect',
      ];
      // moves the vertex at (x, y) by setLatLng, outside any drag
      const moveVertex = (win: Win, layer: any) => {
        const events: string[] = [];
        const record = (e: any) => events.push(e.type);
        moveTypes.forEach((type) => layer.on(type, record));
        const marker = layer.pm._markers
          .flat(Infinity)
          .find((m: any) => m.getLatLng().equals(ll(win, [x, y])));
        expect(marker, 'vertex marker').to.exist;
        expect(() => marker.setLatLng(ll(win, [x + 10, y]))).not.to.throw();
        moveTypes.forEach((type) => layer.off(type, record));
        return { events, latlngs: JSON.stringify(layer.getLatLngs()) };
      };
      const options = {
        allowSelfIntersection: false,
        allowSelfIntersectionEdit: true,
        snappable: true,
      };
      let fresh: ReturnType<typeof moveVertex>;
      let layer: any;
      cy.window().then((w) => {
        const win = w as Win;
        const control: any = make(win).addTo(win.map);
        control.pm.enable(options);
        fresh = moveVertex(win, control);
        control.remove();
        layer = make(win).addTo(win.map);
        layer.pm.enable(options);
      });
      cy.get(mapSelector)
        .trigger('pointerdown', x, y, { which: 1 })
        .trigger('pointermove', x + 10, y, { which: 1 })
        .trigger('pointermove', x + 20, y, { which: 1 })
        .trigger('pointerup', x + 20, y, { which: 1 });
      cy.window().then((w) => {
        const after = moveVertex(w as Win, layer);
        expect(after.events, 'events').not.to.include('pm:markerdragend');
        expect(after.events, 'events').not.to.include('pm:layerreset');
        expect(after, 'same as before any drag').to.deep.eq(fresh);
      });
    });
  });
});
