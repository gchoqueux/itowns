import assert from 'assert';
import * as THREE from 'three';
import MainLoop from 'Core/MainLoop';

describe('MainLoop update traversal', function () {
    const makeNode = (name, parent) => {
        const node = new THREE.Object3D();
        node.name = name;
        node.material = {};
        if (parent) {
            parent.add(node);
        }
        return node;
    };

    function run({ roots, children, attachedReady = true, getObject }) {
        const calls = [];
        const geometryLayer = {
            ready: true,
            visible: true,
            frozen: false,
            attachedLayers: [{
                ready: attachedReady,
                update: (_ctx, _layer, node) => { calls.push(`attached:${node.name}`); },
            }],
            update: (_ctx, _layer, node) => {
                calls.push(`geometry:${node.name}`);
                return children[node.name];
            },
            preUpdate: () => roots,
            postUpdate: () => {},
            info: { clear: () => {} },
        };
        if (getObject) {
            geometryLayer.getObjectToUpdateForAttachedLayers = getObject;
        } else {
            geometryLayer.getObjectToUpdateForAttachedLayers = (obj) => {
                if (obj.parent && obj.material) {
                    return { elements: [obj], parent: obj.parent };
                }
            };
        }
        const view = {
            getLayers: () => [geometryLayer],
            execFrameRequesters: () => {},
        };
        const loop = new MainLoop({}, { renderer: {} });
        loop._update(view, new Set([geometryLayer]), 0);
        return calls;
    }

    it('updates generations breadth-first', function () {
        const scene = new THREE.Object3D();
        const R = makeNode('R', scene);
        const A = makeNode('A', R);
        const B = makeNode('B', R);
        const A1 = makeNode('A1', A);
        const calls = run({
            roots: [R],
            children: { R: [A, B], A: [A1] },
        }).filter(c => c.startsWith('geometry'));
        assert.deepEqual(calls, ['geometry:R', 'geometry:A', 'geometry:B', 'geometry:A1']);
    });

    it('updates multiple roots as one generation', function () {
        const scene = new THREE.Object3D();
        const R1 = makeNode('R1', scene);
        const R2 = makeNode('R2', scene);
        const C1 = makeNode('C1', R1);
        const C2 = makeNode('C2', R2);
        const calls = run({
            roots: [R1, R2],
            children: { R1: [C1], R2: [C2] },
        }).filter(c => c.startsWith('geometry'));
        assert.deepEqual(calls, ['geometry:R1', 'geometry:R2', 'geometry:C1', 'geometry:C2']);
    });

    it('updates attached layers after the whole generation and before the next', function () {
        const scene = new THREE.Object3D();
        const R = makeNode('R', scene);
        const A = makeNode('A', R);
        const B = makeNode('B', R);
        const A1 = makeNode('A1', A);
        const calls = run({
            roots: [R],
            children: { R: [A, B], A: [A1] },
        });
        assert.deepEqual(calls, [
            'geometry:R', 'attached:R',
            'geometry:A', 'geometry:B', 'attached:A', 'attached:B',
            'geometry:A1', 'attached:A1',
        ]);
    });

    it('skips attached layers for detached elements', function () {
        const R = makeNode('R');
        const calls = run({ roots: [R], children: {} });
        assert.deepEqual(calls, ['geometry:R']);
    });

    it('skips attached layers that are not ready', function () {
        const scene = new THREE.Object3D();
        const R = makeNode('R', scene);
        const calls = run({ roots: [R], children: {}, attachedReady: false });
        assert.deepEqual(calls, ['geometry:R']);
    });

    it('throws when the object for attached layers is not a 3D object', function () {
        const scene = new THREE.Object3D();
        const R = makeNode('R', scene);
        assert.throws(() => run({
            roots: [R],
            children: {},
            getObject: () => ({ elements: [{}], parent: scene }),
        }));
    });
});
