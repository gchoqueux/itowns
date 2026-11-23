# Design

## Context

See proposal.md - Why. Current mechanics that shape the approach:

- `MainLoop.updateElements` (`packages/Main/src/Core/MainLoop.ts`) recursively calls `geometryLayer.update(element)`, then immediately updates every ready attached layer on `getObjectToUpdateForAttachedLayers(element)`, then recurses into the returned children. This is depth-first and interleaves attached updates with geometry updates.
- `TiledGeometryLayer.update` decides culling and subdivision. On subdivision it calls `subdivideNode`, which sets `pendingSubdivision = true` and creates children in a microtask (one new level per frame, followed by `notifyChange(node)`). While `pendingSubdivision` is true the node stays displayed (`material.visible = pendingSubdivision`).
- `TiledGeometryLayer.subdivision` returns `false` while any visible, ready, non-frozen raster tile of the node has no data. Combined with "no subdivision → `node.clear()` the children", this forces each intermediate level to load all its raster data before refining.
- The elevation guard uses `material.getCurrentElevationTile()`, which only returns tiles that already have data, so it is inactive on nodes that never loaded or inherited elevation.
- `RasterLayer.update` creates the node's `RasterTile` (inheriting textures via `initFromParent` from the parent's tile) and calls `raster.load()` when the layer and node are visible and `node.material.visible`.
- `RasterTile`'s `refinementCommandCancellationFn` already drops queued commands whose requester is hidden, has visible children, or lost its parent.

## Goals / Non-Goals

**Goals:**
- Generation-by-generation traversal in `MainLoop` for every geometry layer, with attached layers updated per generation.
- Raster layers load only on displayed, non-refining tiles; subdivision no longer waits for color data.
- Bound descent without elevation through the existing `maxDeltaElevationZoom`.

**Non-Goals:**
- Keeping a parent displayed until its children's data are loaded (Cesium-style "renderable" ancestor substitution).
- Forcing a fallback load of root or intermediate levels.
- Changing loading rules of `FeatureGeometryLayer`, `LabelLayer`, `GeoidLayer`, or 3D Tiles / point-cloud data loading.
- Changing scheduler priorities, update strategies, or the one-level-per-frame subdivision deferral.

## Decisions

### D1. Iterative breadth-first traversal in `MainLoop`

Replace the recursive `updateElements` with a loop over generations:

```
current = elementsFromPreUpdate
while current is not empty:
    next = []
    for element in current: next.push(...geometryLayer.update(context, geometryLayer, element) ?? [])
    for element in current: updateAttachedLayers(context, geometryLayer, element)
    current = next
```

`updateAttachedLayers` keeps the current body (`getObjectToUpdateForAttachedLayers`, `isObject3D` check, `attachedLayer.ready`, `update(context, attachedLayer, sub.elements[i], sub.parent)`). Reuse two arrays swapped between generations (cleared with `length = 0`) to avoid per-frame allocations.

- Why in `MainLoop` (generic) rather than a `TiledGeometryLayer` hook: `MainLoop` owns traversal orchestration (AGENTS.md "Responsibilities"); parent-before-child order is preserved, which is the only ordering assumption found in `3dTilesProcessing` (`node.parent.pendingSubdivision`) and point-cloud layers (whose `update` handles its own priority queue and returns `[]`). It also removes unbounded recursion depth.
- Alternative considered: keep depth-first and only defer attached updates to the end of the pass. Rejected: does not provide the requested per-level grouping, and attached layers of level N would run after level N+1 geometry decisions that may have detached nodes.

### D2. "Refining" is expressed with existing tile state; `RasterLayer` owns the deferral

`RasterLayer.update` keeps creating the raster tile on every visible node, but only calls `raster.load()` when the node is displayed and not refining: `node.visible && node.material.visible && !node.pendingSubdivision` (plus existing layer/state checks). After the microtask, subdivided parents have `material.visible = false`, so they are excluded by the existing check; during the placeholder frame, `pendingSubdivision` excludes them.

- Why in `RasterLayer`: the decision "load now or not" belongs to the attached layer's per-node data object orchestration (AGENTS.md "Data loading architecture"), and the user chose to keep non-raster layers unchanged. The rule is family-wide for `ColorLayer` and `ElevationLayer`, so it lives in the parent `RasterLayer`.
- Alternative considered: a new `TileMesh` flag (e.g. `isRefining`). Rejected for now: `pendingSubdivision` + `material.visible` already encode the state; adding a flag duplicates it. Can be introduced later if more layers need the rule.
- Alternative considered: a generic `MainLoop` rule skipping attached updates on non-leaf nodes. Rejected: `FeatureGeometryLayer` must load on non-leaf nodes at `zoom.min`, and raster layers must still create inheritable tiles on refining nodes.

### D3. Relax the subdivision gate in `TiledGeometryLayer.subdivision`

Remove the "any unloaded raster tile blocks subdivision" condition; keep the `pendingSubdivision` early exit. Rewrite the elevation guard to consider the node's elevation tiles that can still be updated — visible layer, not frozen, not in error, not finished — regardless of whether they have data, and block subdivision when `getZoomDelta() > this.maxDeltaElevationZoom` (`getZoomDelta` already treats "no data" as level 0).

Consequence: starting with no elevation, nodes stop at about `maxDeltaElevationZoom` levels below the first elevation level, become displayed, load elevation (and color) there, then descend up to `maxDeltaElevationZoom` further levels with inherited elevation. This keeps bounding volumes (`setBBoxZ`, OBB) and SSE reasonably accurate in relief.

- Alternative considered: keep loading elevation at every level. Rejected by user choice (network cost); the delta guard gives a bounded, configurable trade-off.
- The lookup of "updatable elevation tiles" is added to `LayeredMaterial` next to `getCurrentElevationTile` only if needed for readability; `getCurrentElevationTile` keeps its semantics (used for rendering and `getRasterTileParent`).

### D4. No forced fallback level

Leaves load at their own level per the layer's update strategy. Inheritance through `initFromParent` is unchanged and transitive (refining tiles have raster tiles that inherited from their parent). Tiles with no ancestor data render without that layer's texture until loaded. Existing early-drop (`refinementCommandCancellationFn`) cancels requests for tiles refined before execution.

## Risks / Trade-offs

- [Untextured tiles on first display or fast zoom into unloaded areas] → Accepted per user choice; users wanting progressive display can still use `STRATEGY_PROGRESSIVE`/`STRATEGY_DICHOTOMY`, which load coarser levels on the displayed tile itself.
- [Elevation-less descent produces inaccurate OBB/SSE until elevation loads] → Bounded by `maxDeltaElevationZoom`; tiles refine further once elevation arrives (`rasterElevationLevelChanged` → `setBBoxZ`).
- [Placeholder parent briefly displayed without data while children are created] → One frame; children inherit any available ancestor texture.
- [Breadth-first order changes call order for custom geometry/attached layers] → Parent-before-child preserved; documented in the proposal as a behavioral change.
- [Functional tests or examples that wait on intermediate-level loading may time out or observe different counts] → Run the functional suite and adjust waits only where they relied on intermediate loads.
- [Debug chart `_latestUpdateStartingLevel`] → Unaffected; still set in `preUpdate`.

## Migration Plan

No API migration. `changelog.md` is generated from conventional commits, so describe the behavioral change in the commit bodies (`refactor(MainLoop): ...`, `feat(TiledGeometryLayer): ...`) with a `BREAKING CHANGE:` footer for the loading behavior. Rollback is a revert of those commits.
