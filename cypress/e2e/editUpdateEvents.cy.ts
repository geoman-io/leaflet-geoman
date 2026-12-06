// Turning edit mode off after a drag fires one pm:update, and a text whose
// content changed fires pm:change when it loses focus, as in Leaflet-Geoman
// Pro 2.x.
type Win = Cypress.AUTWindow;

function pointer(win: Win, type: string, x: number, y: number) {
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

describe('edit events', () => {
  const cases: [string, (win: Win) => L.Layer, (l: L.Layer) => Element][] = [
    [
      'Marker',
      (win) =>
        new win.L.Marker(win.map.containerPointToLatLng([300, 200])).addTo(
          win.map
        ),
      (l) => (l as unknown as { _icon: Element })._icon,
    ],
    [
      'CircleMarker',
      (win) =>
        new win.L.CircleMarker(
          win.map.containerPointToLatLng([300, 200])
        ).addTo(win.map),
      (l) => (l as unknown as { _path: Element })._path,
    ],
  ];

  cases.forEach(([name, make, element]) => {
    it(`${name}: turning edit mode off after a drag fires one pm:update`, () => {
      const updates: string[] = [];
      let layer: any;
      cy.window().then((w) => {
        const win = w as Win;
        layer = make(win);
        layer.on('pm:update', (e: any) => updates.push(e.source));
        layer.pm.enable();
        const c = win.map.getContainer();
        element(layer).dispatchEvent(pointer(win, 'pointerdown', 300, 198));
        c.dispatchEvent(pointer(win, 'pointermove', 320, 208));
        c.dispatchEvent(pointer(win, 'pointerup', 320, 208));
      });
      // pm:dragend and pm:edit fire 10 ms after the release
      cy.wait(50);
      cy.window().then((w) => {
        const after = (w as Win).map.latLngToContainerPoint(layer.getLatLng());
        expect(Math.round(after.x), 'dragged').to.eq(320);
        layer.pm.disable();
        expect(updates).to.deep.eq(['Edit']);
      });
    });
  });

  it('Marker: a drag in global drag mode alone fires one pm:update', () => {
    const updates: string[] = [];
    let layer: any;
    cy.window().then((w) => {
      const win = w as Win;
      layer = cases[0][1](win);
      layer.on('pm:update', (e: any) => updates.push(e.source));
      win.map.pm.enableGlobalDragMode();
      const c = win.map.getContainer();
      layer._icon.dispatchEvent(pointer(win, 'pointerdown', 300, 198));
      c.dispatchEvent(pointer(win, 'pointermove', 320, 208));
      c.dispatchEvent(pointer(win, 'pointerup', 320, 208));
    });
    cy.wait(50);
    cy.window().then((w) => {
      const win = w as Win;
      const after = win.map.latLngToContainerPoint(layer.getLatLng());
      expect(Math.round(after.x), 'dragged').to.eq(320);
      win.map.pm.disableGlobalDragMode();
      expect(updates).to.deep.eq(['Edit']);
    });
  });

  it('Text: pm:change fires before pm:edit when a changed text loses focus', () => {
    const events: string[] = [];
    let text: any;
    cy.window().then((w) => {
      const win = w as Win;
      text = new win.L.Marker(win.map.containerPointToLatLng([300, 200]), {
        textMarker: true,
        text: 'Hello',
      }).addTo(win.map);
      ['pm:change', 'pm:edit'].forEach((type) =>
        text.on(type, (e: any) => events.push(`${type} ${e.shape}`))
      );
      text.pm.enable();
      text.pm.focus();
    });
    cy.window().then(() => {
      cy.get(text.pm.getElement()).type('!');
    });
    cy.window().then(() => {
      text.pm.blur();
      expect(events).to.deep.eq(['pm:change Text', 'pm:edit Text']);
    });
  });

  // Since Leaflet 2.0.0-beta.6 a marker removed during its drag fires dragend,
  // so the move is reported; on beta.4 and beta.5 only pm:disable fires.
  it('Polygon: turning edit mode off during a vertex drag ends the drag', () => {
    const events: string[] = [];
    cy.window().then((w) => {
      const win = w as Win;
      const layer: any = new win.L.Polygon(
        (
          [
            [200, 200],
            [300, 200],
            [300, 300],
            [200, 300],
          ] as [number, number][]
        ).map((p) => win.map.containerPointToLatLng(p))
      ).addTo(win.map);
      [
        'pm:markerdragstart',
        'pm:markerdragend',
        'pm:edit',
        'pm:update',
        'pm:disable',
      ].forEach((t) => layer.on(t, () => events.push(t)));
      layer.pm.enable();
      const c = win.map.getContainer();
      layer.pm._markers[0][2]._icon.dispatchEvent(
        pointer(win, 'pointerdown', 300, 300)
      );
      c.dispatchEvent(pointer(win, 'pointermove', 320, 320));
      c.dispatchEvent(pointer(win, 'pointermove', 340, 340));
      layer.pm.disable();
      expect(events).to.deep.eq([
        'pm:markerdragstart',
        'pm:markerdragend',
        'pm:edit',
        'pm:update',
        'pm:disable',
      ]);
      const moved = win.map.latLngToContainerPoint(layer.getLatLngs()[0][2]);
      expect([Math.round(moved.x), Math.round(moved.y)]).to.deep.eq([340, 340]);
      c.dispatchEvent(pointer(win, 'pointerup', 340, 340));
      expect(events).to.have.length(5);
    });
  });

  it('Text: a changed text fires pm:change once when it loses focus', () => {
    const changes: L.LatLng[] = [];
    let text: any;
    cy.window().then((w) => {
      const win = w as Win;
      text = new win.L.Marker(win.map.containerPointToLatLng([300, 200]), {
        textMarker: true,
        text: 'Hello',
      }).addTo(win.map);
      text.on('pm:change', (e: any) => changes.push(e.latlngs));
      text.pm.enable();
      // focus and blur without a change fire nothing
      text.pm.focus();
      text.pm.blur();
      expect(changes).to.have.length(0);
      text.pm.focus();
    });
    cy.window().then(() => {
      cy.get(text.pm.getElement()).type(' World');
    });
    cy.window().then(() => {
      expect(changes, 'while typing').to.have.length(0);
      text.pm.blur();
      expect(changes).to.have.length(1);
      expect(changes[0]).to.deep.eq(text.getLatLng());
    });
  });
});
