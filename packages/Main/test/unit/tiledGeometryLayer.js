import assert from 'assert';
import { Extent, Coordinates } from '@itowns/geographic';
import PlanarView from 'Core/Prefab/PlanarView';
import { CAMERA_TYPE } from 'Renderer/Camera';
import GlobeView from 'Core/Prefab/GlobeView';
import Renderer from './bootstrap';



describe('TiledGeometryLayer', function () {
    const renderer = new Renderer();
    const extent = new Extent(
        'EPSG:4326',
        1000000, 1500000,
        1000000, 1500000,
    );
    const viewPerspective = new PlanarView(renderer.domElement, extent, { renderer });
    const viewOrtho = new PlanarView(renderer.domElement, extent, { renderer, cameraType: CAMERA_TYPE.ORTHOGRAPHIC });

    it('subdivide should compute a screenSize', function () {
        // perspective camera
        viewPerspective.tileLayer.subdivision({ camera: viewPerspective.camera }, viewPerspective.tileLayer.level0Nodes[0]);
        assert.notEqual(viewPerspective.tileLayer.level0Nodes[0].screenSize, undefined);

        // orthographic camera
        viewOrtho.tileLayer.subdivision({ camera: viewOrtho.camera }, viewOrtho.tileLayer.level0Nodes[0]);
        assert.notEqual(viewOrtho.tileLayer.level0Nodes[0].screenSize, undefined);
    });

    describe('subdivision gate', function () {
        const layer = viewPerspective.tileLayer;
        const makeElevationTile = (zoomDelta, overrides = {}) => ({
            visible: true,
            layer: { frozen: false },
            state: { inError: () => false, hasFinished: () => false },
            getZoomDelta: () => zoomDelta,
            ...overrides,
        });
        // level < minSubdivisionLevel makes subdivision() return true once the gate is passed
        const makeNode = (elevationTiles, colorTiles = []) => ({
            level: 0,
            pendingSubdivision: false,
            material: { elevationTiles, getAllTiles: () => [...colorTiles, ...elevationTiles] },
        });
        let savedMinLevel;
        before(() => { savedMinLevel = layer.minSubdivisionLevel; layer.minSubdivisionLevel = 1; });
        after(() => { layer.minSubdivisionLevel = savedMinLevel; });

        it('should not be blocked by an unloaded color tile', function () {
            const colorTile = { hasData: () => false, visible: true };
            assert.ok(layer.subdivision({}, makeNode([], [colorTile])));
        });

        it('should be blocked by an elevation tile without data when the gap is too big', function () {
            const node = makeNode([makeElevationTile(layer.maxDeltaElevationZoom + 1)]);
            assert.equal(layer.subdivision({}, node), false);
        });

        it('should be allowed when the elevation gap is within the delta', function () {
            const node = makeNode([makeElevationTile(layer.maxDeltaElevationZoom)]);
            assert.ok(layer.subdivision({}, node));
        });

        it('should not be blocked by finished, frozen or errored elevation', function () {
            const tooBig = layer.maxDeltaElevationZoom + 1;
            const finished = makeElevationTile(tooBig, { state: { inError: () => false, hasFinished: () => true } });
            const frozen = makeElevationTile(tooBig, { layer: { frozen: true } });
            const errored = makeElevationTile(tooBig, { state: { inError: () => true, hasFinished: () => false } });
            for (const tile of [finished, frozen, errored]) {
                assert.ok(layer.subdivision({}, makeNode([tile])));
            }
        });
    });

    it('should allow hide skirt', function () {
        // planar view
        const viewPlanar = new PlanarView(renderer.domElement, extent, { renderer, hideSkirt: true });
        assert.ok(viewPlanar);

        // globe view
        const placement = { coord: new Coordinates('EPSG:4326', 4.631512, 43.675626), range: 3919 };
        const viewGlobe = new GlobeView(renderer.domElement, placement, { renderer, hideSkirt: true });
        assert.ok(viewGlobe);
    });
});
