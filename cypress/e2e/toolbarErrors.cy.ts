// A toolbar API call that throws fires pm:error on the map first, as
// Leaflet-Geoman Pro 2.x did.
describe('pm:error from the toolbar', () => {
  const mapSelector = '#map';

  it('fires pm:error on the map before each toolbar API throws', () => {
    cy.get(mapSelector);
    cy.window().then(({ map }) => {
      const errors: unknown[] = [];
      map.on('pm:error', (e) => {
        errors.push({
          source: e.source,
          message: e.message,
          payload: e.payload,
          type: e.type,
        });
      });
      map.pm.Toolbar.createCustomControl({ name: 'taken' });
      const toolbar = map.pm.Toolbar as any;
      const calls: [() => unknown, string][] = [
        [() => toolbar.copyDrawControl('Polygon', ''), 'Button has no name'],
        [
          () => toolbar.copyDrawControl('Polygon', { name: '' }),
          'Button has no name',
        ],
        [
          () => toolbar.copyDrawControl('Polygon', { name: 'taken' }),
          'Button with this name already exists',
        ],
        [() => toolbar.createCustomControl({}), 'Button has no name'],
        [
          () => toolbar.createCustomControl({ name: 'taken' }),
          'Button with this name already exists',
        ],
        [() => toolbar.changeActionsOfControl('', []), 'No name passed'],
        [
          () => toolbar.changeActionsOfControl('drawPolygon'),
          'No actions passed',
        ],
        [
          () => toolbar.changeActionsOfControl('nope', []),
          'Button with this name not exists',
        ],
      ];
      calls.forEach(([call, message], i) => {
        // a TypeError from the app's window, so match its name and message
        let thrown: Error | undefined;
        try {
          call();
        } catch (e) {
          thrown = e as Error;
        }
        expect(thrown?.name, message).to.equal('TypeError');
        expect(thrown?.message).to.equal(message);
        // fired once, before the throw reached the caller
        expect(errors, message).to.have.length(i + 1);
        expect(errors[i]).to.deep.equal({
          source: 'Toolbar',
          message,
          payload: undefined,
          type: 'pm:error',
        });
      });
    });
  });

  it('fires nothing when the calls succeed', () => {
    cy.get(mapSelector);
    cy.window().then(({ map }) => {
      let fired = 0;
      map.on('pm:error', () => fired++);
      map.pm.Toolbar.copyDrawControl('Polygon', { name: 'PolygonCopy' });
      map.pm.Toolbar.createCustomControl({ name: 'custom' });
      map.pm.Toolbar.changeActionsOfControl('custom', ['cancel']);
      expect(fired).to.equal(0);
    });
  });
});
