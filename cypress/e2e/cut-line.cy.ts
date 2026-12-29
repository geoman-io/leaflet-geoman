import type { FeatureCollection } from 'geojson';

type XY = [number, number];

describe('Cut polyline', () => {
  it('removes the middle of a line drawn and cut with the toolbar', () => {
    cy.viewport(800, 480);
    cy.window().then(({ map }) => {
      map.getContainer().style.height = '480px';
      map.invalidateSize().setView([52.2, 12.1], 10);
      map.pm.setGlobalOptions({ snappable: false });
    });

    cy.toolbarButton('polyline').click();
    cy.get('#map').click(200, 230).click(650, 270).click(650, 270);
    cy.toolbarButton('cut').click();
    cy.get('#map')
      .click(350, 140)
      .click(520, 140)
      .click(520, 350)
      .click(350, 350)
      .click(350, 140);

    cy.window().then(({ map }) => {
      const parts = (map.pm.getGeomanDrawLayers() as L.Polyline[])
        .map((part) => part.getLatLngs() as L.LatLng[])
        .sort((a, b) => a[0].lng - b[0].lng);
      expect(parts).to.have.length(2);
      const start = map.containerPointToLatLng([200, 230]);
      const end = map.containerPointToLatLng([650, 270]);
      [200, 350, 520, 650].forEach((x, i) => {
        const endpoint = parts[Math.floor(i / 2)][i % 2];
        const ratio = (x - 200) / (650 - 200);
        expect(endpoint.lng).to.be.closeTo(
          start.lng + ratio * (end.lng - start.lng),
          1e-10
        );
        expect(endpoint.lat).to.be.closeTo(
          start.lat + ratio * (end.lat - start.lat),
          1e-10
        );
      });
    });
  });

  it('clips straight and bent lines against the polygon interior only', () => {
    cy.window().then(({ map, L }) => {
      const cut = map.pm.Draw.Cut as unknown as {
        _cutLayer(cutter: L.Polygon, line: L.Polyline): FeatureCollection;
      };
      const clip = (line: XY[], rings: XY[][]) =>
        cut
          ._cutLayer(
            new L.Polygon(
              rings.map((ring) => ring.map(([x, y]) => new L.LatLng(y, x)))
            ),
            new L.Polyline(line.map(([x, y]) => new L.LatLng(y, x)))
          )
          .features.map(({ geometry }) => {
            expect(geometry.type).to.eq('LineString');
            return (geometry as GeoJSON.LineString).coordinates;
          });

      const box: XY[] = [
        [0, 0],
        [6, 0],
        [6, 6],
        [0, 6],
      ];
      const notch: XY[] = [
        [0, 0],
        [6, 0],
        [6, 6],
        [4, 6],
        [4, 2],
        [2, 2],
        [2, 6],
        [0, 6],
      ];
      const hole: XY[] = [
        [2, 2],
        [2, 4],
        [4, 4],
        [4, 2],
      ];
      const diagonal: XY[] = [
        [0, 0],
        [6, 6],
        [0, 6],
      ];
      const cases: {
        name: string;
        rings: XY[][];
        line: XY[];
        expected: XY[][];
      }[] = [
        {
          name: 'bent interior run across the arms of a U',
          rings: [notch],
          line: [
            [-1, 4],
            [1, 4],
            [1, 1],
            [5, 1],
            [5, 4],
            [7, 4],
          ],
          expected: [
            [
              [-1, 4],
              [0, 4],
            ],
            [
              [6, 4],
              [7, 4],
            ],
          ],
        },
        {
          name: 'straight across a concavity',
          rings: [notch],
          line: [
            [-1, 4],
            [7, 4],
          ],
          expected: [
            [
              [-1, 4],
              [0, 4],
            ],
            [
              [2, 4],
              [4, 4],
            ],
            [
              [6, 4],
              [7, 4],
            ],
          ],
        },
        {
          name: 'across a hole',
          rings: [box, hole],
          line: [
            [-1, 3],
            [7, 3],
          ],
          expected: [
            [
              [-1, 3],
              [0, 3],
            ],
            [
              [2, 3],
              [4, 3],
            ],
            [
              [6, 3],
              [7, 3],
            ],
          ],
        },
        {
          name: 'along a hole boundary',
          rings: [box, hole],
          line: [
            [-1, 2],
            [7, 2],
          ],
          expected: [
            [
              [-1, 2],
              [0, 2],
            ],
            [
              [2, 2],
              [4, 2],
            ],
            [
              [6, 2],
              [7, 2],
            ],
          ],
        },
        {
          name: 'vertex tangent',
          rings: [box],
          line: [
            [-1, 1],
            [1, -1],
          ],
          expected: [
            [
              [-1, 1],
              [1, -1],
            ],
          ],
        },
        {
          name: 'endpoint touch',
          rings: [box],
          line: [
            [-1, 3],
            [0, 3],
          ],
          expected: [
            [
              [-1, 3],
              [0, 3],
            ],
          ],
        },
        {
          name: 'crossing exactly through two vertices',
          rings: [box],
          line: [
            [-1, -1],
            [7, 7],
          ],
          expected: [
            [
              [-1, -1],
              [0, 0],
            ],
            [
              [6, 6],
              [7, 7],
            ],
          ],
        },
        {
          name: 'coincident diagonal edge',
          rings: [diagonal],
          line: [
            [-1, -1],
            [7, 7],
          ],
          expected: [
            [
              [-1, -1],
              [7, 7],
            ],
          ],
        },
        {
          name: 'coincident edge followed by an interior run',
          rings: [box],
          line: [
            [-1, 0],
            [3, 0],
            [3, 4],
            [7, 4],
          ],
          expected: [
            [
              [-1, 0],
              [3, 0],
            ],
            [
              [6, 4],
              [7, 4],
            ],
          ],
        },
      ];
      const matches = (actual: number[][][], expected: XY[][]) =>
        actual.length === expected.length &&
        expected.every(
          (part, i) =>
            part.length === actual[i].length &&
            part.every(
              ([x, y], j) =>
                Math.abs(x - actual[i][j][0]) < 1e-10 &&
                Math.abs(y - actual[i][j][1]) < 1e-10
            )
        );
      const failures = cases
        .filter(
          ({ rings, line, expected }) => !matches(clip(line, rings), expected)
        )
        .map(({ name }) => name);

      const seed = 0x517c2029;
      let state = seed;
      const random = () =>
        (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
      let seededFailures = 0;
      for (let i = 0; i < 741; i += 1) {
        const x = 8 + random() * 8;
        const y = 47 + random() * 8;
        const dx = 0.02 + random() * 0.05;
        const dy = (random() - 0.5) * 0.03;
        const a = 0.15 + random() * 0.2;
        const b = 0.65 + random() * 0.2;
        const at = (t: number): XY => [x + t * dx, y + t * dy];
        const left = at(a)[0];
        const right = at(b)[0];
        const ring: XY[] = [
          [left, y - 0.03],
          [right, y - 0.03],
          [right, y + 0.03],
          [left, y + 0.03],
        ];
        // The box crosses at x(a) and x(b), independently of the clipper.
        const expected = [
          [at(0), at(a)],
          [at(b), at(1)],
        ];
        const actual = clip([at(0), at(1)], [ring]).sort(
          (m, n) => m[0][0] - n[0][0]
        );
        if (!matches(actual, expected)) seededFailures += 1;
      }

      expect({ failures, seededFailures }, `seed ${seed}`).to.deep.equal({
        failures: [],
        seededFailures: 0,
      });
    });
  });
});
