describe('Draw Rectangle', () => {
  const mapSelector = '#map';

  it('draws a rectangle', () => {
    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).should('have.class', 'geoman-draw-cursor');

    cy.get(mapSelector).click(200, 200).click(400, 350);

    cy.get(mapSelector).should('not.have.class', 'geoman-draw-cursor');

    cy.toolbarButton('edit')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.hasVertexMarkers(4);
    cy.hasMiddleMarkers(0);
  });

  it('properly snaps rectangle edge', () => {
    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(200, 200).click(400, 350);

    cy.toolbarButton('rectangle').click();

    cy.get(mapSelector).click(600, 250);

    // manual testing
    // clicking close to the other rectangle should finish the rectangle
    // aligned with the existing rectangle due to snapping
  });

  it('makes rectangle edge non-draggable during draw', () => {
    cy.toolbarButton('rectangle').click();

    cy.get(mapSelector).click(200, 200);

    cy.window().then(({ map, L }) => {
      cy.get(mapSelector)
        .then(() => {
          let l;
          map.eachLayer((layer) => {
            if (layer instanceof L.Marker) {
              l = layer;
            }
          });
          return l;
        })
        .as('marker');
    });

    cy.get('@marker').then((marker) => {
      expect(marker._pmTempLayer).to.equal(true);
      expect(marker.options.draggable).to.equal(false);
    });
  });

  it('Multiple Cuts', () => {
    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(191, 216).click(608, 323);

    cy.toolbarButton('cut').click();
    cy.get(mapSelector)
      .click(226, 349)
      .click(230, 105)
      .click(270, 349)
      .click(226, 349);

    cy.toolbarButton('cut').click();
    cy.get(mapSelector)
      .click(293, 356)
      .click(293, 122)
      .click(340, 367)
      .click(293, 356);

    cy.toolbarButton('cut').click();
    cy.get(mapSelector)
      .click(364, 345)
      .click(363, 138)
      .click(414, 368)
      .click(364, 345);

    cy.toolbarButton('edit').click();
    cy.hasVertexMarkers(16);
  });

  it('goes back to blue after self-intersection removed', () => {
    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(100, 50).click(700, 400);

    cy.toolbarButton('cut').click();
    cy.get(mapSelector)
      .click(200, 200)
      .click(250, 230)
      .click(300, 250)
      .click(370, 200)
      .click(200, 200);

    cy.toolbarButton('cut').click();
    cy.get(mapSelector)
      .click(200, 300)
      .click(250, 270)
      .click(300, 250)
      .click(370, 300)
      .click(200, 300);

    cy.toolbarButton('edit').click();
    cy.hasVertexMarkers(12);

    cy.get(mapSelector).rightclick(300, 250);

    cy.window().then(({ map }) => {
      const rect = (map.pm.getGeomanDrawLayers() as L.Rectangle[])[0];
      expect(rect.options.color).to.not.equal('#f00000ff');
    });
  });

  it('remove empty coord rings', () => {
    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(100, 50).click(700, 400);

    cy.toolbarButton('cut').click();
    cy.get(mapSelector)
      .click(200, 200)
      .click(300, 250)
      .click(370, 200)
      .click(200, 200);

    cy.toolbarButton('edit').click();
    cy.hasVertexMarkers(7);

    cy.get(mapSelector).rightclick(300, 250);

    cy.window().then(({ map }) => {
      const rect = (map.pm.getGeomanDrawLayers() as L.Rectangle[])[0];
      const geojson = rect.toGeoJSON();
      const coords = geojson.geometry.coordinates;
      expect(coords.length).to.equal(1);
    });
  });

  it('enable continueDrawing', () => {
    cy.window().then(({ map }) => {
      map.pm.setGlobalOptions({ continueDrawing: true });
    });

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(191, 216).click(608, 323);

    cy.get(mapSelector).click(230, 230).click(350, 350);

    cy.window().then(({ map }) => {
      const latlng = map.pm.Draw.Rectangle._hintMarker.getLatLng();
      const pxLatLng = map.containerPointToLatLng([350, 350]);
      expect(pxLatLng).to.deep.equal(latlng);
    });

    cy.toolbarButton('edit').click();
    cy.hasVertexMarkers(8);
  });

  it('disable popup on layer while drawing', () => {
    let rect: L.Rectangle | null = null;
    cy.window().then(({ map, L }) => {
      map.on('pm:create', (e) => {
        e.layer.bindPopup('Popup test');
        if (e.layer instanceof L.Rectangle) {
          rect = e.layer;
        }
      });
    });

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(100, 50).click(700, 400);

    cy.toolbarButton('marker').click();
    cy.get(mapSelector).click(300, 250);

    cy.toolbarButton('edit').click();

    cy.window().then(({ map }) => {
      const len = (map.pm.getGeomanDrawLayers() as L.Rectangle[]).length;
      expect(len).to.equal(2);

      const text = rect!.getPopup()!.getContent();
      expect(text).to.equal('Popup test');
    });
  });

  it('disable popup on pmIgnore-layer while drawing', () => {
    let rect: L.Rectangle | null = null;
    cy.window().then(({ map, L }) => {
      map.on('pm:create', (e) => {
        e.layer.bindPopup('Popup test');
        if (e.layer instanceof L.Rectangle) {
          e.layer.options.pmIgnore = true;
          rect = e.layer;
        }
      });
    });

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(100, 50).click(700, 400);

    cy.toolbarButton('marker').click();
    cy.get(mapSelector).click(300, 250);

    cy.toolbarButton('edit').click();

    cy.window().then(({ map }) => {
      const len = (map.pm.getGeomanDrawLayers() as L.Rectangle[]).length;
      expect(len).to.equal(1);

      const text = rect!.getPopup()!.getContent();
      expect(text).to.equal('Popup test');
    });
  });

  it('prevent not correct created snaplist', () => {
    cy.window().then(({ map }) => {
      map.on('pm:create', (e) => {
        map.removeLayer(e.layer);
        map.addLayer(e.layer);
      });
    });

    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(200, 200).click(400, 350);

    cy.window().then(({ map }) => {
      expect(map.pm.Draw.Rectangle._snapList).to.equal(undefined);
    });
  });

  it('make layer snappable with pmIgnore', () => {
    // create snapping layer
    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(200, 200).click(400, 350);

    // test 1: snapIgnore: undefined, pmIgnore: undefined, optIn: false --> snappable
    cy.toolbarButton('rectangle').click();
    // click or mousemove is needed to init snapList
    cy.get(mapSelector).click(200, 100);

    let layer: L.Rectangle;
    cy.window().then(({ map }) => {
      expect(map.pm.Draw.Rectangle._snapList!.length).to.equal(1);
      map.pm.disableDraw();
      [layer] = map.pm.getGeomanDrawLayers() as L.Rectangle[];
    });

    // test 2: snapIgnore: true, pmIgnore: undefined, optIn: false --> not snappable
    cy.window().then(() => {
      layer.options.snapIgnore = true;
    });
    cy.toolbarButton('rectangle').click();
    // click or mousemove is needed to init snapList
    cy.get(mapSelector).click(200, 100);

    cy.window().then(({ map }) => {
      expect(map.pm.Draw.Rectangle._snapList!.length).to.equal(0);
      map.pm.disableDraw();
    });

    // test 3: snapIgnore: false, pmIgnore: true, optIn: false --> snappable
    cy.window().then(() => {
      layer.options.snapIgnore = false;
      layer.options.pmIgnore = true;
    });
    cy.toolbarButton('rectangle').click();
    // click or mousemove is needed to init snapList
    cy.get(mapSelector).click(200, 100);

    cy.window().then(({ map }) => {
      expect(map.pm.Draw.Rectangle._snapList!.length).to.equal(1);
      map.pm.disableDraw();
    });

    // test 4: snapIgnore: undefined, pmIgnore: true, optIn: false --> not snappable
    cy.window().then(() => {
      delete layer.options.snapIgnore;
      layer.options.pmIgnore = true;
    });
    cy.toolbarButton('rectangle').click();
    // click or mousemove is needed to init snapList
    cy.get(mapSelector).click(200, 100);

    cy.window().then(({ map }) => {
      expect(map.pm.Draw.Rectangle._snapList!.length).to.equal(0);
      map.pm.disableDraw();
    });

    // test 5: snapIgnore: undefined, pmIgnore: false, optIn: true --> snappable
    cy.window().then(({ L }) => {
      delete layer.options.snapIgnore;
      layer.options.pmIgnore = false;
      L.PM.setOptIn(true);
    });
    cy.toolbarButton('rectangle').click();
    // click or mousemove is needed to init snapList
    cy.get(mapSelector).click(200, 100);

    cy.window().then(({ map }) => {
      expect(map.pm.Draw.Rectangle._snapList!.length).to.equal(1);
      map.pm.disableDraw();
    });

    // test 6: snapIgnore: undefined, pmIgnore: true, optIn: true --> not snappable
    cy.window().then(({ L }) => {
      layer.options.pmIgnore = true;
      L.PM.setOptIn(true);
    });
    cy.toolbarButton('rectangle').click();
    // click or mousemove is needed to init snapList
    cy.get(mapSelector).click(200, 100);

    cy.window().then(({ map }) => {
      expect(map.pm.Draw.Rectangle._snapList!.length).to.equal(0);
      map.pm.disableDraw();
    });

    // test 7: snapIgnore: false, pmIgnore: true, optIn: true --> snappable
    cy.window().then(() => {
      layer.options.snapIgnore = false;
    });
    cy.toolbarButton('rectangle').click();
    // click or mousemove is needed to init snapList
    cy.get(mapSelector).click(200, 100);

    cy.window().then(({ map }) => {
      expect(map.pm.Draw.Rectangle._snapList!.length).to.equal(1);
      map.pm.disableDraw();
    });
  });

  it('requireSnapToFinish', () => {
    cy.window().then(({ map }) => {
      map.pm.setGlobalOptions({
        requireSnapToFinish: true,
        snapSegment: false,
      });
    });

    cy.toolbarButton('polygon').click();
    cy.get(mapSelector)
      .click(150, 250)
      .click(160, 50)
      .click(250, 50)
      .click(150, 250);

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(350, 250).click(190, 60);

    cy.window().then(({ map }) => {
      expect(1).to.eq((map.pm.getGeomanDrawLayers() as L.Rectangle[]).length);
    });

    cy.get(mapSelector).click(250, 50);

    cy.window().then(({ map }) => {
      expect(2).to.eq((map.pm.getGeomanDrawLayers() as L.Rectangle[]).length);
    });
  });

  it('requireSnapToFinish not applied for first layer', () => {
    cy.window().then(({ map }) => {
      map.pm.setGlobalOptions({
        requireSnapToFinish: true,
        snapSegment: false,
      });
    });

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(350, 250).click(190, 60);

    cy.window().then(({ map }) => {
      expect(1).to.eq((map.pm.getGeomanDrawLayers() as L.Rectangle[]).length);
    });

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(450, 250).click(390, 60);

    cy.window().then(({ map }) => {
      expect(1).to.eq((map.pm.getGeomanDrawLayers() as L.Rectangle[]).length);
    });
  });

  it('map property is added after creation', () => {
    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(350, 250).click(190, 60);

    cy.window().then(({ map }) => {
      const layer = (map.pm.getGeomanDrawLayers() as L.Rectangle[])[0];
      expect(layer.pm._map).to.not.eq(undefined);
    });
  });

  it('drags a whole LayerGroup', () => {
    cy.window().then(({ map, L }) => {
      const fg = new L.FeatureGroup().addTo(map);
      map.pm.setGlobalOptions({ layerGroup: fg, syncLayersOnDrag: true });
    });

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(191, 216).click(608, 323);

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(230, 230).click(350, 350);

    cy.toolbarButton('drag').click();

    cy.window().then(({ map }) => {
      const layers = map.pm.getGeomanDrawLayers() as L.Rectangle[];
      const center1 = layers[0].getCenter();
      const center2 = layers[1].getCenter();

      const layer = layers[0];
      layer.pm._dragMixinOnMouseDown({
        originalEvent: { button: 0 },
        target: layer,
        latlng: map.containerPointToLatLng([290, 290]),
      });
      layer.pm._dragMixinOnMouseMove({
        originalEvent: { button: 0 },
        target: layer,
        latlng: map.containerPointToLatLng([500, 320]),
      });
      layer.pm._dragMixinOnMouseUp({
        originalEvent: { button: 0 },
        target: layer,
        latlng: map.containerPointToLatLng([320, 320]),
      });

      expect(center1.equals(layers[0].getCenter())).to.eq(false);
      expect(center2.equals(layers[1].getCenter())).to.eq(false);
    });
  });

  it('ends a drag released outside the map and restores map panning', () => {
    let dragEnded = 0;
    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(191, 216).click(608, 323);

    cy.toolbarButton('drag').click();

    const startDrag = (win: Cypress.AUTWindow) => {
      const { map } = win;
      const layer = map.pm.getGeomanDrawLayers()[0] as L.Rectangle;
      layer.pm._dragMixinOnMouseDown({
        originalEvent: { button: 0 },
        target: layer,
        latlng: map.containerPointToLatLng([300, 250]),
      });
      layer.pm._dragMixinOnMouseMove({
        originalEvent: { button: 0 },
        target: layer,
        latlng: map.containerPointToLatLng([350, 280]),
      });
      expect(layer.pm.dragging()).to.eq(true);
      expect(map.dragging.enabled()).to.eq(false);
      return layer;
    };
    const releaseOutside = (win: Cypress.AUTWindow) => {
      const outside = win.document.createElement('div');
      win.document.body.appendChild(outside);
      outside.dispatchEvent(
        new win.PointerEvent('pointerup', {
          bubbles: true,
          clientX: 5,
          clientY: 5,
        })
      );
      outside.remove();
    };

    cy.window().then((win) => {
      const layer = startDrag(win);
      layer.on('pm:dragend', () => {
        dragEnded += 1;
      });
      releaseOutside(win);
      // Map panning comes back on release; the drag state clears on a timeout.
      expect(win.map.dragging.enabled()).to.eq(true);
    });

    cy.wait(50);

    cy.window().then((win) => {
      const layer = win.map.pm.getGeomanDrawLayers()[0] as L.Rectangle;
      expect(layer.pm.dragging()).to.eq(false);
      expect(dragEnded).to.eq(1);
      // The listeners are gone: a later release does not end the drag again.
      releaseOutside(win);
    });

    cy.wait(50);

    // Switching to another window mid-drag also ends it.
    cy.window().then((win) => {
      expect(dragEnded).to.eq(1);
      startDrag(win);
      win.dispatchEvent(new win.FocusEvent('blur'));
      expect(win.map.dragging.enabled()).to.eq(true);
    });

    cy.wait(50);

    cy.then(() => {
      expect(dragEnded).to.eq(2);
    });
  });

  it('ignores a release after the map was removed mid-drag', () => {
    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(191, 216).click(608, 323);

    cy.toolbarButton('drag').click();

    cy.window().then((win) => {
      const { map } = win;
      const layer = map.pm.getGeomanDrawLayers()[0] as L.Rectangle;
      layer.pm._dragMixinOnMouseDown({
        originalEvent: { button: 0 },
        target: layer,
        latlng: map.containerPointToLatLng([300, 250]),
      });
      map.remove();
      // Would throw reading the removed map pane.
      win.document.body.dispatchEvent(
        new win.PointerEvent('pointerup', {
          bubbles: true,
          clientX: 5,
          clientY: 5,
        })
      );
    });
  });

  it('drags syncLayers', () => {
    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(191, 216).click(608, 323);

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(230, 230).click(350, 350);

    cy.toolbarButton('drag').click();

    cy.window().then(({ map }) => {
      const layers = map.pm.getGeomanDrawLayers() as L.Rectangle[];
      let center1 = layers[0].getCenter();
      let center2 = layers[1].getCenter();

      const layer = layers[0];
      // if this layer is dragged, all layers on the map should dragged too
      layer.pm.options.syncLayersOnDrag = layers;

      // Drag both layers
      layer.pm._dragMixinOnMouseDown({
        originalEvent: { button: 0 },
        target: layer,
        latlng: map.containerPointToLatLng([290, 290]),
      });
      layer.pm._dragMixinOnMouseMove({
        originalEvent: { button: 0 },
        target: layer,
        latlng: map.containerPointToLatLng([500, 320]),
      });
      layer.pm._dragMixinOnMouseUp({
        originalEvent: { button: 0 },
        target: layer,
        latlng: map.containerPointToLatLng([320, 320]),
      });

      expect(center1.equals(layers[0].getCenter())).to.eq(false);
      expect(center2.equals(layers[1].getCenter())).to.eq(false);

      center1 = layers[0].getCenter();
      center2 = layers[1].getCenter();

      const layer2 = layers[1];
      // Drag only layer2
      layer2.pm._dragMixinOnMouseDown({
        originalEvent: { button: 0 },
        target: layer2,
        latlng: map.containerPointToLatLng([290, 290]),
      });
      layer2.pm._dragMixinOnMouseMove({
        originalEvent: { button: 0 },
        target: layer2,
        latlng: map.containerPointToLatLng([500, 320]),
      });
      layer2.pm._dragMixinOnMouseUp({
        originalEvent: { button: 0 },
        target: layer2,
        latlng: map.containerPointToLatLng([320, 320]),
      });

      expect(center1.equals(layers[0].getCenter())).to.eq(true);
      expect(center2.equals(layers[1].getCenter())).to.eq(false);
    });
  });

  it('allows only one of two rectangles to be editable', () => {
    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(200, 200).click(400, 350);

    cy.window().then(({ map }) => {
      (
        map.pm.getGeomanDrawLayers() as L.Rectangle[]
      )[0].pm.options.allowEditing = false;
    });

    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(500, 200).click(400, 350);

    cy.toolbarButton('edit')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.hasVertexMarkers(4);
    cy.hasMiddleMarkers(0);
  });

  it('allows only one of two rectangles to be rotateable', () => {
    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(200, 200).click(400, 350);

    cy.window().then(({ map }) => {
      (
        map.pm.getGeomanDrawLayers() as L.Rectangle[]
      )[0].pm.options.allowRotation = false;
    });

    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(500, 200).click(400, 350);

    cy.toolbarButton('rotate')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.hasRotateHandles(1);
    cy.hasVertexMarkers(0);
    cy.hasMiddleMarkers(0);
  });

  it('check if MAX_LATITUDE of CRS is used', () => {
    cy.window().then(({ map }) => {
      map.setZoom(0);
    });
    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(350, 250);

    cy.window().then(({ L, map }) => {
      // move the hintMarker outside of the map bounds (max is 85.0511287798)
      map.pm.Draw.Rectangle._hintMarker.setLatLng(new L.LatLng(87, -302));

      const drawRect = map.pm.Draw.Rectangle;

      const markers = [
        drawRect._hintMarker,
        drawRect._startMarker,
        ...drawRect._styleMarkers!,
      ];
      const latlngs = markers.map((m) => m.getLatLng());

      // check if the two top markers has the maximum lat of 85.0511287798 (and not 87)
      let maxLatUsed = 0;
      latlngs.forEach((latlng) => {
        if (
          latlng.lat.toFixed(9) ===
          L.SphericalMercatorProjection.MAX_LATITUDE.toFixed(9)
        ) {
          maxLatUsed += 1;
        }
      });

      expect(maxLatUsed).to.eq(2);
    });
  });

  it('Canvas drags syncLayers', () => {
    let mapCanvas: L.Map;

    cy.window().then(({ L, map }) => {
      map.remove();
      const tiles = new L.TileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }
      );

      // create the map
      mapCanvas = new L.Map('map', {
        renderer: new L.Canvas(),
      })
        .setView([51.505, -0.09], 13)
        .addLayer(tiles);

      // add leaflet-geoman toolbar
      mapCanvas.pm.addControls();
    });

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(191, 216).click(608, 323);

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(230, 230).click(350, 350);

    cy.toolbarButton('drag').click();

    cy.window().then(() => {
      const layers = mapCanvas.pm.getGeomanDrawLayers() as L.Rectangle[];
      let center1 = layers[0].getCenter();
      let center2 = layers[1].getCenter();

      const layer = layers[0];
      // if this layer is dragged, all layers on the map should dragged too
      layer.pm.options.syncLayersOnDrag = layers;

      // Drag both layers
      layer.pm._dragMixinOnMouseDown({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([290, 290]),
      });
      layer.pm._dragMixinOnMouseMove({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([500, 320]),
      });
      layer.pm._dragMixinOnMouseUp({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([320, 320]),
      });

      expect(center1.equals(layers[0].getCenter())).to.eq(false);
      expect(center2.equals(layers[1].getCenter())).to.eq(false);

      center1 = layers[0].getCenter();
      center2 = layers[1].getCenter();

      const layer2 = layers[1];
      // Drag only layer2
      layer2.pm._dragMixinOnMouseDown({
        originalEvent: { button: 0 },
        target: layer2,
        latlng: mapCanvas.containerPointToLatLng([290, 290]),
      });
      layer2.pm._dragMixinOnMouseMove({
        originalEvent: { button: 0 },
        target: layer2,
        latlng: mapCanvas.containerPointToLatLng([500, 320]),
      });
      layer2.pm._dragMixinOnMouseUp({
        originalEvent: { button: 0 },
        target: layer2,
        latlng: mapCanvas.containerPointToLatLng([320, 320]),
      });

      expect(center1.equals(layers[0].getCenter())).to.eq(true);
      expect(center2.equals(layers[1].getCenter())).to.eq(false);
    });
  });

  it('preferCanvas - drag a simple layer', () => {
    let mapCanvas: L.Map;

    cy.window().then(({ L, map }) => {
      map.remove();
      const tiles = new L.TileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }
      );

      // create the map
      mapCanvas = new L.Map('map', {
        renderer: new L.Canvas(),
      })
        .setView([51.505, -0.09], 13)
        .addLayer(tiles);

      // add leaflet-geoman toolbar
      mapCanvas.pm.addControls();
    });

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(191, 216).click(608, 323);

    cy.toolbarButton('drag').click();

    cy.window().then(() => {
      const layers = mapCanvas.pm.getGeomanDrawLayers() as L.Rectangle[];
      const center1 = layers[0].getCenter();

      const layer = layers[0];

      // Drag both layers
      layer.pm._dragMixinOnMouseDown({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([290, 290]),
      });
      layer.pm._dragMixinOnMouseMove({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([500, 320]),
      });
      layer.pm._dragMixinOnMouseUp({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([320, 320]),
      });

      expect(center1.equals(layers[0].getCenter())).to.eq(false);
    });
  });

  it('Canvas renderer - drag a simple layer', () => {
    let mapCanvas: L.Map;

    cy.window().then(({ L, map }) => {
      map.remove();
      const tiles = new L.TileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }
      );

      // create the map
      mapCanvas = new L.Map('map', {
        renderer: new L.Canvas(),
      })
        .setView([51.505, -0.09], 13)
        .addLayer(tiles);

      // add leaflet-geoman toolbar
      mapCanvas.pm.addControls();
    });

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(191, 216).click(608, 323);

    cy.toolbarButton('drag').click();

    cy.window().then(() => {
      const layers = mapCanvas.pm.getGeomanDrawLayers() as L.Rectangle[];
      const center1 = layers[0].getCenter();

      const layer = layers[0];

      // Drag both layers
      layer.pm._dragMixinOnMouseDown({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([290, 290]),
      });
      layer.pm._dragMixinOnMouseMove({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([500, 320]),
      });
      layer.pm._dragMixinOnMouseUp({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([320, 320]),
      });

      expect(center1.equals(layers[0].getCenter())).to.eq(false);
    });
  });

  it('Canvas & SVG renderer - drag two layers', () => {
    let mapCanvas: L.Map;
    let rect1: L.Rectangle;
    let rect2: L.Rectangle;

    cy.window().then(({ L, map }) => {
      map.remove();
      const tiles = new L.TileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }
      );

      // create the map
      mapCanvas = new L.Map('map', {
        renderer: new L.Canvas(),
      })
        .setView([51.505, -0.09], 13)
        .addLayer(tiles);

      // add leaflet-geoman toolbar
      mapCanvas.pm.addControls();

      mapCanvas.on('pm:create', (e) => {
        rect1 = e.layer as L.Rectangle;
        rect2 = new L.Rectangle(rect1.getBounds(), {
          renderer: new L.SVG(),
        }).addTo(mapCanvas);
      });
    });

    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(191, 216).click(608, 323);

    cy.toolbarButton('drag').click();

    // Canvas layer
    cy.window().then(({ L }) => {
      const center1 = rect1.getCenter();

      const layer = rect1;

      // Drag both layers
      layer.pm._dragMixinOnMouseDown({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([290, 290]),
      });
      layer.pm._dragMixinOnMouseMove({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([500, 320]),
      });
      layer.pm._dragMixinOnMouseUp({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([320, 320]),
      });

      expect(center1.equals(rect1.getCenter())).to.eq(false);
      expect(mapCanvas.getRenderer(rect1) instanceof L.Canvas).to.eq(true);
    });

    // SVG layer
    cy.window().then(({ L }) => {
      const center1 = rect2.getCenter();

      const layer = rect2;

      // Drag both layers
      layer.pm._dragMixinOnMouseDown({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([290, 290]),
      });
      layer.pm._dragMixinOnMouseMove({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([500, 320]),
      });
      layer.pm._dragMixinOnMouseUp({
        originalEvent: { button: 0 },
        target: layer,
        latlng: mapCanvas.containerPointToLatLng([320, 320]),
      });

      expect(center1.equals(rect2.getCenter())).to.eq(false);
      expect(mapCanvas.getRenderer(rect2) instanceof L.SVG).to.eq(true);
    });
  });

  it('change color of Rectangle while drawing', () => {
    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(220, 220);
    cy.get(mapSelector).trigger('pointermove', 300, 300);

    cy.window().then(({ map }) => {
      const style = {
        color: 'red',
      };
      map.pm.setGlobalOptions({ pathOptions: style });

      const layer = map.pm.Draw.Rectangle._layer;
      expect(layer.options.color).to.eql('red');
    });
  });

  it('Return correct corners of rotated rectangle while drawing', () => {
    cy.window().then(({ map }) => {
      map.pm.setGlobalOptions({ rectangleAngle: 45 });
    });

    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(220, 220);
    cy.get(mapSelector).trigger('pointermove', 500, 300);

    cy.window().then(({ map }) => {
      const corners = map.pm.Draw.Rectangle._findCorners();
      expect(
        corners[0].equals([51.50820824957313, -0.13801574707031253])
      ).to.eql(true);
      expect(
        corners[1].equals([51.48897254548231, -0.10711669921875001])
      ).to.eql(true);
      expect(
        corners[2].equals([51.499660050014434, -0.08995056152343751])
      ).to.eql(true);
      expect(
        corners[3].equals([51.51889124411909, -0.12084960937500001])
      ).to.eql(true);
    });
  });

  it('edit correctly after a rotated rectangle is imported', () => {
    cy.window().then(({ map, L }) => {
      const coords = JSON.parse(
        '{"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[[-0.122532,51.507986],[-0.117474,51.518864],[-0.06784,51.509926],[-0.072898,51.499046],[-0.122532,51.507986]]]}}'
      );
      const rectangle = new L.Rectangle([
        [0, 0],
        [0, 0],
      ]);
      rectangle.setLatLngs(
        (new L.GeoJSON(coords).getLayers()[0] as L.Polygon).getLatLngs()
      );
      rectangle.addTo(map);
    });

    cy.toolbarButton('edit').click();

    cy.window().then(({ map }) => {
      const layer = (map.pm.getGeomanLayers() as L.Rectangle[])[0];
      const marker1 = (layer.pm._markers as L.Marker[][])[0][0];
      marker1.fire('dragstart', { target: marker1 });
      marker1.setLatLng(map.containerPointToLatLng([200, 120]));
      marker1.fire('drag', { target: marker1 });
      marker1.fire('dragend', { target: marker1 });

      const expected = [
        {
          x: 200,
          y: 120,
        },
        {
          x: 618,
          y: 241,
        },
        {
          x: 629,
          y: 204,
        },
        {
          x: 211,
          y: 83,
        },
      ];

      const px = (layer.getLatLngs() as L.LatLng[][])[0].map((latlng) => {
        const point = map.latLngToContainerPoint(latlng);
        // Leaflet 2 returns fractional pixels; Leaflet 1 rounds them
        return { x: Math.round(point.x), y: Math.round(point.y) };
      });

      expect(px).to.eql(expected);
    });
  });

  it('on vertex click', (done) => {
    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(200, 200);
    cy.get(mapSelector).click(300, 300);

    cy.window().then(({ map }) => {
      let count = 0;
      const layer = (map.pm.getGeomanDrawLayers() as L.Rectangle[])[0];
      layer.on('pm:vertexclick', () => {
        count += 1;
        if (count >= 2) {
          expect(count).to.eql(2);
          setTimeout(done, 100);
        }
      });
    });

    cy.toolbarButton('edit').click();
    cy.get(mapSelector).click(200, 200);
    cy.get(mapSelector).click(300, 300);
  });

  it('prevents drawing rectangle where all corners have the same position', () => {
    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(200, 200);
    cy.get(mapSelector).click(200, 200);

    cy.window().then(({ map }) => {
      expect((map.pm.getGeomanDrawLayers() as L.Rectangle[]).length).to.eql(0);
    });
  });

  it("doesn't snap to the vertex", () => {
    cy.window().then(({ map }) => {
      map.pm.setGlobalOptions({ snapVertex: false });
    });

    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(90, 250).click(150, 50);

    cy.toolbarButton('rectangle')
      .click()
      .closest('.button-container')
      .should('have.class', 'active');

    cy.get(mapSelector).click(150, 60).click(250, 90);

    cy.window().then(({ map }) => {
      const layer = (map.pm.getGeomanDrawLayers() as L.Rectangle[])[1];
      expect((layer.getLatLngs() as L.LatLng[][])[0][1].lat).to.be.closeTo(
        51.52529983831507,
        1e-10
      );
      expect((layer.getLatLngs() as L.LatLng[][])[0][1].lng).to.be.closeTo(
        -0.15003204345703128,
        1e-10
      );
    });

    cy.toolbarButton('edit').click();

    cy.get(mapSelector)
      .trigger('pointerdown', 150, 60, { which: 1 })
      .trigger('pointermove', 150, 55, { which: 1 })
      .trigger('pointerup', 150, 55, { which: 1 });

    cy.window().then(({ map }) => {
      const layer = (map.pm.getGeomanDrawLayers() as L.Rectangle[])[1];
      expect((layer.getLatLngs() as L.LatLng[][])[0][1].lat).to.be.closeTo(
        51.525833847122584,
        1e-10
      );
      expect((layer.getLatLngs() as L.LatLng[][])[0][1].lng).to.be.closeTo(
        -0.13286590576171878,
        1e-10
      );
    });
  });

  it('drags with the pointer that started the drag and ends on pointercancel', () => {
    cy.toolbarButton('rectangle').click();
    cy.get(mapSelector).click(200, 200).click(400, 350);
    cy.toolbarButton('drag').click();

    let start: L.LatLng;
    cy.window().then(({ map }) => {
      const layer = (map.pm.getGeomanDrawLayers() as L.Rectangle[])[0];
      start = layer.getCenter();
      cy.wrap(layer._path).trigger('pointerdown', { pointerId: 1, button: 0 });
    });
    // a second finger must not move the layer
    cy.get(mapSelector).trigger('pointermove', 450, 400, { pointerId: 2 });
    cy.window().then(({ map }) => {
      const layer = (map.pm.getGeomanDrawLayers() as L.Rectangle[])[0];
      expect(layer.getCenter().equals(start)).to.eq(true);
    });

    cy.get(mapSelector).trigger('pointermove', 350, 300, { pointerId: 1 });
    cy.get(mapSelector).trigger('pointercancel', 350, 300, { pointerId: 1 });
    // the drag state is cleared in a timeout after the drag ends
    cy.window().should(({ map }) => {
      const layer = (map.pm.getGeomanDrawLayers() as L.Rectangle[])[0];
      expect(layer.getCenter().equals(start)).to.eq(false);
      expect(layer.pm.dragging()).to.eq(false);
      expect(map.dragging.enabled()).to.eq(true);
    });
  });
});

describe('Edit Rectangle corner snapping', () => {
  const mapSelector = '#map';
  type Win = Cypress.AUTWindow;
  const ll = (win: Win, x: number, y: number) =>
    win.map.containerPointToLatLng([x, y]);

  // A rectangle from (200, 200) to (300, 300) in edit mode, and a triangle
  // whose vertex at (310, 312) is the snap target
  function setup(win: Win, beforeEnable?: (rect: L.Rectangle) => void) {
    new win.L.Polygon([
      ll(win, 310, 312),
      ll(win, 420, 312),
      ll(win, 420, 420),
    ]).addTo(win.map);
    const rect = new win.L.Rectangle([
      ll(win, 200, 200),
      ll(win, 300, 300),
    ]).addTo(win.map);
    beforeEnable?.(rect);
    rect.pm.enable();
    return rect;
  }

  // drags the corner at (300, 300) to (307, 309), about 4 px from the target
  function dragCorner() {
    cy.get(mapSelector)
      .trigger('pointerdown', 300, 300, { which: 1 })
      .trigger('pointermove', 304, 305, { which: 1 })
      .trigger('pointermove', 307, 309, { which: 1 })
      .trigger('pointerup', 307, 309, { which: 1 });
  }

  // the dragged corner, in the layer and on its marker, is the target
  function expectSnapped() {
    cy.window().then((w) => {
      const win = w as Win;
      const rect = win.map.pm.getGeomanLayers()[1] as L.Rectangle;
      const target = ll(win, 310, 312);
      const ring = rect.getLatLngs()[0] as L.LatLng[];
      const corner = ring.reduce((a, b) =>
        a.distanceTo(target) <= b.distanceTo(target) ? a : b
      );
      expect(corner.lat).to.be.closeTo(target.lat, 1e-9);
      expect(corner.lng).to.be.closeTo(target.lng, 1e-9);
      const marker = (rect.pm as any)._markers[0].find((m: L.Marker) =>
        m.getLatLng().equals(corner)
      );
      expect(marker, 'corner marker at the snapped corner').to.exist;
    });
  }

  const cases: [string, (win: Win, rect: L.Rectangle) => void][] = [
    ['no options change', () => {}],
    [
      'setGlobalOptions',
      (win) => {
        win.map.pm.setGlobalOptions({ continueDrawing: true });
      },
    ],
    ['applyOptions', (win, rect) => (rect.pm as any).applyOptions()],
    [
      'snappable off and on',
      (win) => {
        win.map.pm.setGlobalOptions({ snappable: false });
        win.map.pm.setGlobalOptions({ snappable: true });
      },
    ],
    [
      'pinning on and off',
      (win) => {
        win.map.pm.setGlobalOptions({ pinning: true });
        win.map.pm.setGlobalOptions({ pinning: false });
      },
    ],
    ['setOptions', (win, rect) => rect.pm.setOptions({ snapDistance: 30 })],
    ['a second enable', (win, rect) => rect.pm.enable()],
  ];
  cases.forEach(([name, trigger]) => {
    it(`snaps the rectangle corner after ${name}`, () => {
      cy.window().then((w) => {
        const win = w as Win;
        trigger(win, setup(win));
      });
      dragCorner();
      expectSnapped();
    });
  });

  it('snaps the rectangle corner after a vetoed drag reset the markers', () => {
    let veto = true;
    cy.window().then((w) => {
      const win = w as Win;
      setup(win);
      win.map.pm.unstable_validators.push(
        (c) => !(veto && c.action === 'edit:vertexmove')
      );
    });
    // vetoed: _onMarkerDragEnd rebuilds the markers and calls applyOptions
    dragCorner();
    cy.window().then((w) => {
      const win = w as Win;
      const rect = win.map.pm.getGeomanLayers()[1] as L.Rectangle;
      const ring = rect.getLatLngs()[0] as L.LatLng[];
      expect(ring.some((p) => p.equals(ll(win, 300, 300), 1e-9))).to.eq(true);
      veto = false;
    });
    dragCorner();
    expectSnapped();
  });

  it('unbinds corner handlers an override returns anew on each call', () => {
    const seen: L.LatLng[] = [];
    cy.window().then((w) => {
      const win = w as Win;
      const defaults =
        win.L.PM.Edit.Rectangle.prototype.unstable_cornerDragHandlers;
      const rect = setup(win, (r) => {
        // new closures on each call, around the default handlers
        (r.pm as any).unstable_cornerDragHandlers = function (this: any) {
          const d = defaults.call(this);
          return {
            dragstart(this: any, e: any) {
              d.dragstart.call(this, e);
            },
            drag(this: any, e: any) {
              seen.push(e.target.getLatLng().clone());
              d.drag.call(this, e);
            },
            dragend(this: any, e: any) {
              d.dragend.call(this, e);
            },
          };
        };
      });
      (rect.pm as any).applyOptions();
      (rect.pm as any).applyOptions();
    });
    dragCorner();
    cy.window().then((w) => {
      const win = w as Win;
      // once per move, and the second move sees the snapped marker
      expect(seen).to.have.length(2);
      const target = ll(win, 310, 312);
      expect(seen[1].lat).to.be.closeTo(target.lat, 1e-9);
      expect(seen[1].lng).to.be.closeTo(target.lng, 1e-9);
    });
    expectSnapped();
  });

  it('fires pm:snap and pm:markerdrag once per move after several setGlobalOptions', () => {
    const counts = { snap: 0, markerdrag: 0 };
    cy.window().then((w) => {
      const win = w as Win;
      const rect = setup(win);
      win.map.pm.setGlobalOptions({ continueDrawing: true });
      win.map.pm.setGlobalOptions({ continueDrawing: false });
      (rect.pm as any).applyOptions();
      rect.on('pm:snap', () => (counts.snap += 1));
      rect.on('pm:markerdrag', () => (counts.markerdrag += 1));
    });
    dragCorner();
    cy.window().then(() => {
      // two moves: the second lands within snap distance
      expect(counts.markerdrag).to.eq(2);
      expect(counts.snap).to.eq(1);
    });
    expectSnapped();
  });
});
