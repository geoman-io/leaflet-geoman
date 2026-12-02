// Leaflet-Geoman Free and Pro on one page replace each other's `pm`, so a
// map throws a clear error instead. Copies of one edition keep working.
describe('Free and Pro on one page', () => {
  const load = (order: string) => {
    cy.visit(`/cypress/fixtures/editions.html?load=${order}`);
    return cy.window().its('geoman');
  };
  const both = (freeVersion: string) =>
    `Leaflet-Geoman: Leaflet-Geoman Free ${freeVersion} and Leaflet-Geoman Pro 9.9.9-pro are both loaded on this page. Load only Leaflet-Geoman Pro, which includes Free.`;

  ['free,pro', 'pro,free'].forEach((order) => {
    it(`throws naming both editions when loaded as ${order}`, () => {
      load(order).then(({ copies, map, error }: any) => {
        expect(map).to.equal(undefined);
        expect(error).to.equal(both(copies.free.freeVersion));
        expect(copies.free.edition).to.equal('free');
        expect(copies.free.version).to.equal(copies.free.freeVersion);
        expect(copies.pro.freeVersion).to.equal(copies.free.freeVersion);
      });
    });
  });

  it('works with the same edition loaded twice', () => {
    load('free,free-again').then(({ copies, map, error }: any) => {
      expect(error).to.equal(undefined);
      expect(copies.free).not.to.equal(copies['free-again']);
      // the copy loaded last owns the init hooks, as before
      expect(map.pm).to.be.instanceOf(copies['free-again'].Map);
      expect(copies['free-again'].edition).to.equal('free');
    });
  });
});
