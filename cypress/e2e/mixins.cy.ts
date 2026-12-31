describe('KeyboardMixin', () => {
  it('Should unbind event listeners that bound by the KeyboardMixin after the map is destroyed', () => {
    cy.window().then((window) => {
      const { map, document } = window;

      map.remove();

      const isWindowBlurEventUnbound = !Object.entries(
        window._leaflet_events
      ).some(([name, handler]) => name.startsWith('blur') && handler);
      expect(
        isWindowBlurEventUnbound,
        'window blur event listener is not unbound'
      ).to.eq(true);

      const isKeyUpDownEventUnbound = !Object.entries(
        document._leaflet_events
      ).some(([name, handler]) => name.startsWith('key') && handler);
      expect(
        isKeyUpDownEventUnbound,
        'document keyboard event listener is not unbound'
      ).to.eq(true);
    });
  });
});

describe('Segment snapping', () => {
  it('preserves the exact latitude and longitude of rectangle edges', () => {
    cy.window().then(({ map, L }) => {
      map.setView([51, -0.1], 6, { animate: false });
      L.rectangle([
        [48, -6.1],
        [51, -0.1],
      ]).addTo(map);

      const marker = L.marker([51.04, -3]).addTo(map);
      marker.pm.enable({ snappable: true });
      marker.fire('pm:drag');
      expect(marker.getLatLng().lat).to.eq(51);
      marker.fire('pm:dragend');

      marker.setLatLng([49, -0.06]).fire('pm:drag');
      expect(marker.getLatLng().lng).to.eq(-0.1);
    });
  });

  it('preserves the shared coordinate when snapping to the midpoint', () => {
    cy.window().then(({ map, L }) => {
      map.setView([51, -0.1], 6, { animate: false });
      L.polyline([
        [51, -3.1],
        [51, 2.9],
      ]).addTo(map);

      const marker = L.marker([51.04, -0.05]).addTo(map);
      marker.pm.enable({ snappable: true, snapMiddle: true });
      marker.fire('pm:drag');
      expect(marker.getLatLng().lng).to.be.closeTo(-0.1, 1e-9);
      expect(marker.getLatLng().lat).to.eq(51);
    });
  });
});
