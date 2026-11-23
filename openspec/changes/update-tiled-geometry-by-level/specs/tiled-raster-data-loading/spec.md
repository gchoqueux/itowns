# Spec Delta

## Purpose

Defines which quadtree tiles of a tiled geometry layer request raster (color and elevation) data, and how tile subdivision interacts with data availability, so that only tiles that are finally displayed download data.

## ADDED Requirements

### Requirement: Refining tiles do not request raster data
A raster layer attached to a tiled geometry layer SHALL NOT request data for a tile that is being refined into children during the current update pass, even while that tile is still displayed as a placeholder until its children exist.

#### Scenario: Tile starts subdividing
- **GIVEN** a visible tile without data for an attached color layer
- **WHEN** the update pass decides to subdivide the tile
- **THEN** no data request is issued for this tile by the color layer

#### Scenario: Tile already replaced by its children
- **GIVEN** a tile whose children are created and displayed
- **WHEN** the update pass runs
- **THEN** no color or elevation data request is issued for the parent tile

### Requirement: Displayed tiles request raster data at their own level
A raster layer SHALL request data for a tile that is visible, displayed and not being refined, when the layer is visible, not frozen, and the tile's data can still be updated. The requested level SHALL follow the layer's update strategy.

#### Scenario: Leaf tile is displayed
- **GIVEN** a visible, displayed tile that is not subdivided, and a visible, non-frozen color layer with available data
- **WHEN** the update pass runs
- **THEN** the color layer issues one data request for this tile

#### Scenario: Hidden or frozen layer
- **WHEN** the raster layer is hidden or frozen
- **THEN** no data request is issued for any tile

### Requirement: Refining tiles keep an inheritable raster state
A raster layer SHALL create its per-tile raster state on every visible tile it is updated on, including refining tiles, so that children inherit the textures of their nearest ancestor that has data.

#### Scenario: Child inherits an ancestor texture
- **GIVEN** a tile at level 3 with loaded color data, and descendants at levels 4 and 5 that were refined without loading data
- **WHEN** the level 5 tiles are displayed
- **THEN** they display the level 3 texture until their own data are loaded

#### Scenario: No ancestor data available
- **GIVEN** no ancestor of a displayed tile has color data
- **WHEN** the tile is displayed while its data are loading
- **THEN** the tile is displayed without that color layer's texture until its data are loaded

### Requirement: Missing color data does not block subdivision
Subdivision of a tile SHALL NOT be prevented because color data of the tile are not loaded or are still loading.

#### Scenario: Subdivision with unloaded color tile
- **GIVEN** a tile whose screen-space error requires subdivision and whose color data are not loaded
- **WHEN** the update pass evaluates the tile
- **THEN** the tile is subdivided

### Requirement: Subdivision bounded by elevation level gap
Subdivision of a tile SHALL be prevented when a visible, non-frozen elevation layer can still update the tile and the gap between the tile's target elevation level and its current elevation level (level 0 when no elevation data is available) exceeds the layer's maximum elevation zoom delta.

#### Scenario: No elevation data yet
- **GIVEN** a maximum elevation zoom delta of 7, an elevation layer with data, and a tile at elevation target level 8 with no elevation data loaded or inherited
- **WHEN** the update pass evaluates the tile
- **THEN** the tile is not subdivided and requests its elevation data

#### Scenario: Inherited elevation within the allowed gap
- **GIVEN** a maximum elevation zoom delta of 7 and a tile at elevation target level 10 inheriting level 5 elevation data
- **WHEN** the update pass evaluates the tile and its screen-space error requires subdivision
- **THEN** the tile is subdivided without requesting elevation data

#### Scenario: Elevation can no longer be updated
- **WHEN** the tile's elevation data cannot be updated anymore (finished, in error, frozen or hidden layer)
- **THEN** the elevation gap does not prevent subdivision

### Requirement: Stale raster requests are dropped
A pending raster data request for a tile SHALL be dropped before execution when the tile is no longer displayed, is removed, has visible children, or its layer was removed.

#### Scenario: Tile refined while a request is pending
- **GIVEN** a pending color request for a tile
- **WHEN** the tile's children become visible before the request executes
- **THEN** the request is dropped without fetching data

### Requirement: Non-raster attached layers keep their loading rules
Feature, label and geoid layers attached to a tiled geometry layer SHALL keep their own rules for which tiles request data; the deferral of raster loading SHALL NOT apply to them.

#### Scenario: Feature layer at its configured level
- **GIVEN** a feature layer attached to the tiled geometry layer that loads at level 14
- **WHEN** a visible level 14 tile is refined into children
- **THEN** the feature layer still requests data for the level 14 tile
