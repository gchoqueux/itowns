# Proposal

## Why

`MainLoop` updates a geometry layer depth-first: each node's attached layers are updated immediately after the node, and the whole branch is processed before its siblings. For `TiledGeometryLayer`, subdivision is also blocked until every raster tile of a node is loaded, so each intermediate quadtree level downloads color and elevation data that are replaced as soon as the children are shown. This wastes network traffic and delays displaying the tiles that are actually needed.

## What Changes

- `MainLoop` traverses the elements returned by a geometry layer's `preUpdate`/`update` level by level (breadth-first): all elements of one generation are updated before any element of the next generation, instead of recursing down each branch.
- Attached layers of a generation are updated only after the geometry layer has evaluated the whole generation, so they observe each node's final state for that update (displayed, refining, culled).
- Raster attached layers (`ColorLayer`, `ElevationLayer`) no longer start data loads on nodes that are being refined into children; they still create the node's raster tile so children can inherit ancestor textures.
- A tiled node's subdivision is no longer blocked because its color/elevation data are not loaded yet. Subdivision remains bounded by the existing `maxDeltaElevationZoom` guard, which now also applies when the node's elevation tile has no data yet.
- Displayed leaf tiles load their data directly at their own level; while loading, they display inherited ancestor textures if available, otherwise no texture (no forced loading of intermediate or root levels).
- Non-raster attached layers (`FeatureGeometryLayer`, `LabelLayer`, `GeoidLayer`) keep their current loading rules; only their call order changes.
- **BREAKING (behavioral)**: intermediate quadtree levels are no longer progressively displayed with their own data during zoom; the first view may show untextured tiles until the final tiles are loaded. Custom attached layers relying on being updated immediately after their node (before its siblings) see a different call order.

## Capabilities

### New Capabilities
- `geometry-layer-update-traversal`: order in which the main loop updates a geometry layer's elements and its attached layers during a frame.
- `tiled-raster-data-loading`: which quadtree tiles request raster (color/elevation) data, and how subdivision interacts with data availability.

### Modified Capabilities

_None (no existing specs)._

## Impact

- Code: `packages/Main/src/Core/MainLoop.ts` (`updateElements`), `packages/Main/src/Layer/TiledGeometryLayer.js` (`update`, `subdivision`), `packages/Main/src/Layer/RasterLayer.js` (`update`). Possibly `packages/Main/src/Renderer/LayeredMaterial.ts` for elevation-guard lookup.
- Other geometry layers using `MainLoop` traversal (`C3DTilesLayer`, `OGC3DTilesLayer`, point-cloud layers, `FeatureGeometryLayer` as a root layer) get breadth-first order; parent-before-child order is preserved.
- Network: fewer raster requests when zooming; elevation requests are issued at most every `maxDeltaElevationZoom` levels on the way down.
- Tests: new unit tests for traversal order, raster deferral and subdivision guard; functional tests that wait for tile loading must still pass.
- No public API signature change; no new dependency.
