// Draw, Cut, Rectangle and Text fire pm:error on the map with or before
// their thrown or logged errors, as Leaflet-Geoman Pro 2.x did. The errors
// themselves are unchanged.
describe('pm:error from draw, cut and editors', () => {
  const mapSelector = '#map';
  type Win = Cypress.AUTWindow;

  // the TypeError or Error comes from the app's window, so match by name
  const thrown = (call: () => unknown) => {
    try {
      call();
    } catch (e) {
      return { name: (e as Error).name, message: (e as Error).message };
    }
    return undefined;
  };
  const record = (win: Win) => {
    const errors: { source: string; message: string; payload: unknown }[] = [];
    win.map.on('pm:error', (e: any) =>
      errors.push({ source: e.source, message: e.message, payload: e.payload })
    );
    return errors;
  };

  it('Draw: enable without a shape and createNewDrawInstance', () => {
    cy.get(mapSelector);
    cy.window().then((w) => {
      const win = w as Win;
      const errors = record(win);
      const draw = win.map.pm.Draw as any;
      const noShape = `Error: Please pass a shape as a parameter. Possible shapes are: ${draw.getShapes().join(',')}`;
      expect(thrown(() => draw.enable())).to.deep.eq({
        name: 'Error',
        message: noShape,
      });
      expect(
        thrown(() => draw.createNewDrawInstance('Polygon', 'Line'))
      ).to.deep.eq({ name: 'TypeError', message: 'Draw Type already exists' });
      expect(
        thrown(() => draw.createNewDrawInstance('Copy', 'Nope'))
      ).to.deep.eq({
        name: 'TypeError',
        message: 'There is no class PM.Draw.Nope',
      });
      // also from the toolbar's copyDrawControl
      expect(
        thrown(() =>
          win.map.pm.Toolbar.copyDrawControl('Nope', { name: 'Copy2' })
        )?.message
      ).to.eq('There is no class PM.Draw.Nope');
      expect(errors).to.deep.eq([
        { source: 'Draw', message: noShape, payload: undefined },
        {
          source: 'Draw',
          message: 'Draw Type already exists',
          payload: undefined,
        },
        {
          source: 'Draw',
          message: 'There is no class PM.Draw.Nope',
          payload: undefined,
        },
        {
          source: 'Draw',
          message: 'There is no class PM.Draw.Nope',
          payload: undefined,
        },
      ]);
    });
  });

  it('Cut: a polygon that cannot be intersected', () => {
    cy.get(mapSelector);
    cy.window().then((w) => {
      const win = w as Win;
      const { map, L } = win;
      const ll = (x: number, y: number) => map.containerPointToLatLng([x, y]);
      const target = new L.Polygon([
        ll(100, 100),
        ll(200, 100),
        ll(200, 200),
        ll(100, 200),
      ]).addTo(map);
      // stands in for a self-intersecting polygon, which makes turf throw
      (target as any).toGeoJSON = () => {
        throw new Error('bad geometry');
      };
      const cutter = new L.Polygon([ll(150, 50), ll(250, 50), ll(250, 150)]);
      const errors = record(win);
      const consoleError = cy.stub(win.console, 'error');
      map.pm.enableGlobalCutMode();
      (map.pm.Draw as any).Cut.cut(cutter);
      map.pm.disableGlobalCutMode();
      const message = "You can't cut polygons with self-intersections";
      expect(errors).to.deep.eq([
        { source: 'Cut', message, payload: undefined },
      ]);
      expect(consoleError).to.have.been.calledOnceWith(message);
    });
  });

  it('Rectangle: adjusting the markers of a layer with no LatLngs', () => {
    cy.get(mapSelector);
    cy.window().then((w) => {
      const win = w as Win;
      const { map, L } = win;
      const rect = new L.Rectangle([
        map.containerPointToLatLng([100, 100]),
        map.containerPointToLatLng([200, 200]),
      ]).addTo(map);
      rect.pm.enable();
      const errors = record(win);
      const consoleError = cy.stub(win.console, 'error');
      const pm = rect.pm as any;
      rect.setLatLngs([]);
      pm._adjustAllMarkers(pm._cornerMarkers[0]);
      expect(errors).to.deep.eq([
        {
          source: 'Rectangle',
          message: 'The layer has no LatLngs',
          payload: { layer: rect },
        },
      ]);
      expect(consoleError).to.have.been.calledOnceWith(
        'The layer has no LatLngs'
      );
    });
  });

  it('Text: focus and blur on a layer that is not enabled', () => {
    cy.get(mapSelector);
    cy.window().then((w) => {
      const win = w as Win;
      const { map, L } = win;
      const text = new L.Marker(map.containerPointToLatLng([300, 200]), {
        textMarker: true,
        text: 'Hello',
      }).addTo(map);
      // its editor has seen the map; now it is off
      text.pm.enable();
      text.pm.disable();
      const errors = record(win);
      const notEnabled = { name: 'TypeError', message: 'Layer is not enabled' };
      expect(thrown(() => text.pm.focus())).to.deep.eq(notEnabled);
      expect(thrown(() => text.pm.blur())).to.deep.eq(notEnabled);
      const fired = {
        source: 'Text',
        message: 'Layer is not enabled',
        payload: { layer: text },
      };
      expect(errors).to.deep.eq([fired, fired]);
    });
  });
});
