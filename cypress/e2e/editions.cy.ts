// Leaflet-Geoman Free and Pro hooking the same Leaflet replace each other's
// `pm`, so a map throws a clear error instead. Copies of one edition, and
// editions that each hook their own Leaflet, keep working.
describe('Free and Pro on one page', () => {
  const visit = (query: string) => {
    cy.visit(`/cypress/fixtures/editions.html?${query}`);
    return cy.window().its('geoman');
  };
  const both = (freeVersion: string) =>
    `Leaflet-Geoman: Leaflet-Geoman Free ${freeVersion} and Leaflet-Geoman Pro 9.9.9-pro are both loaded for the same Leaflet. Load only Leaflet-Geoman Pro, which includes Free, then reload the page.`;

  ['free,pro', 'pro,free'].forEach((order) => {
    it(`throws naming both editions when loaded as ${order}`, () => {
      visit(`load=${order}`).then(({ copies, map, error }: any) => {
        expect(map).to.equal(undefined);
        expect(error).to.equal(both(copies.free.freeVersion));
        expect(copies.free.edition).to.equal('free');
        expect(copies.free.version).to.equal(copies.free.freeVersion);
        expect(copies.pro.freeVersion).to.equal(copies.free.freeVersion);
      });
    });

    it(`works when the editions hook two Leaflets, loaded as ${order}`, () => {
      visit(`load=${order}&leaflets=two`).then(
        ({ copies, map, error, map2, error2, L, L2 }: any) => {
          expect(L2).not.to.equal(L);
          expect(error).to.equal(undefined);
          expect(error2).to.equal(undefined);
          expect(map.pm).to.be.instanceOf(copies.free.Map);
          expect(map2.pm).to.be.instanceOf(copies.pro.Map);
        }
      );
    });
  });

  it('works with the same edition loaded twice', () => {
    visit('load=free,free-again').then(({ copies, map, error }: any) => {
      expect(error).to.equal(undefined);
      expect(copies.free).not.to.equal(copies['free-again']);
      // the copy loaded last owns the init hooks, as before
      expect(map.pm).to.be.instanceOf(copies['free-again'].Map);
      expect(copies['free-again'].edition).to.equal('free');
    });
  });

  it('throws from reInitLayer for a map created before Pro loaded', () => {
    visit('load=').then(async ({ L, load }: any) => {
      const free = await load('free');
      free.setOptIn(true);
      const map = new L.Map('map');
      expect(map.pm).to.equal(undefined);
      await load('pro');
      map.options.pmIgnore = false;
      expect(() => free.reInitLayer(map)).to.throw(both(free.freeVersion));
      expect(map.pm).to.equal(undefined);
    });
  });
});
