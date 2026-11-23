# Tasks

## 1. Breadth-first traversal in MainLoop

- [x] 1.1 Add `packages/Main/test/unit/mainloop.js` with a mock view/geometry layer/attached layer calling `MainLoop#_update`, covering the scenarios of `specs/geometry-layer-update-traversal/spec.md` (order `R, A, B, A1`; multiple roots; attached updates after the whole generation and before the next; detached element skipped; non-ready attached layer skipped; non-3D object throws). Verify the ordering tests fail on the current code with `npm run base-test-unit -- test/unit/mainloop.js` (from `packages/Main`).
- [x] 1.2 Replace the recursive `updateElements` in `packages/Main/src/Core/MainLoop.ts` with the generation loop of design D1 (geometry pass, then attached pass via an extracted `updateAttachedLayers`, two reused arrays); verify `test/unit/mainloop.js` passes.
- [x] 1.3 Verify other geometry layers are unaffected by running `npm run base-test-unit -- test/unit/view.js test/unit/globeview.js test/unit/3dtileslayerprocess.js test/unit/potree.js test/unit/potree2.js test/unit/entwine.js test/unit/featuregeometrylayer.js test/unit/label.js` and `npm run typecheck` (repo root).

## 2. Defer raster loading on refining tiles

- [x] 2.1 In `packages/Main/test/unit/layeredmaterialnodeprocessing.js`, add cases: a node with `pendingSubdivision = true` gets its raster tile but issues no scheduler command; a node with `material.visible = false` issues none; a displayed, non-refining leaf issues exactly one. Verify the `pendingSubdivision` case fails on the current code.
- [x] 2.2 Update `RasterLayer.update` in `packages/Main/src/Layer/RasterLayer.js` per design D2 (always create/keep the raster tile, load only when displayed and not refining) and update its JSDoc; verify the new tests pass.

## 3. Relax the subdivision gate

- [x] 3.1 In `packages/Main/test/unit/tiledGeometryLayer.js`, add `subdivision()` cases: unloaded color tile no longer blocks; elevation tile without data at target level > `maxDeltaElevationZoom` blocks; inherited elevation within the delta allows; finished/frozen elevation does not block. Verify the first two fail on the current code.
- [x] 3.2 Update `TiledGeometryLayer.subdivision` in `packages/Main/src/Layer/TiledGeometryLayer.js` per design D3 (remove the unloaded-tile gate; elevation guard over updatable elevation tiles regardless of data; add a `LayeredMaterial` helper only if it improves readability) and update the class/method JSDoc describing subdivision and `maxDeltaElevationZoom`; verify `test/unit/tiledGeometryLayer.js` and `test/unit/layeredmaterial.js` pass.

## 4. Integration checks

- [ ] 4.1 Run `npm run lint`, `npm run typecheck` and `npm run test-unit` at the repository root; verify all pass.
- [ ] 4.2 Run `npm run test-functional` with `CHROME` set to a Chrome/Chromium binary; verify all pass, adjusting only waits that relied on intermediate-level loading (report the run as not executed if no browser is available).
- [ ] 4.3 Manually compare network requests in `examples/view_3d_map.html` and `examples/view_25d_map.html` before/after while zooming from the initial view: verify fewer color requests at intermediate levels, elevation requested at most every `maxDeltaElevationZoom` levels, final tiles textured, and no persistent holes.
