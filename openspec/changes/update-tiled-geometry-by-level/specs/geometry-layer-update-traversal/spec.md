# Spec Delta

## Purpose

Defines the order in which the main loop updates the elements of a geometry layer and the layers attached to it during a single update pass.

## ADDED Requirements

### Requirement: Breadth-first element update
During a layer update pass, the main loop SHALL update the elements of a geometry layer generation by generation: every element returned for generation N SHALL be updated by the geometry layer before any element of generation N+1 is updated. A parent element SHALL always be updated before its children.

#### Scenario: Siblings are updated before grandchildren
- **GIVEN** a geometry layer whose pre-update returns root `R`, and whose update of `R` returns children `A` and `B`, and whose update of `A` returns `A1`
- **WHEN** the main loop runs an update pass for this layer
- **THEN** the geometry layer update order is `R`, `A`, `B`, `A1`

#### Scenario: Multiple roots are processed as one generation
- **GIVEN** a geometry layer whose pre-update returns roots `R1` and `R2`, each returning children
- **WHEN** the main loop runs an update pass for this layer
- **THEN** `R1` and `R2` are both updated before any of their children

### Requirement: Attached layers updated after their generation
For each generation, the main loop SHALL update attached layers on that generation's elements only after the geometry layer has updated every element of the generation, and before any element of the next generation is updated.

#### Scenario: Attached layer sees the evaluated generation
- **GIVEN** a geometry layer with one ready attached layer, and a generation containing elements `A` and `B`
- **WHEN** the main loop runs an update pass
- **THEN** the geometry layer updates `A` and `B` before the attached layer is updated on `A` or `B`
- **AND** the attached layer is updated on `A` and `B` before the geometry layer updates any child of `A` or `B`

#### Scenario: Removed elements are not passed to attached layers
- **WHEN** an element no longer has a parent after its geometry update
- **THEN** attached layers are not updated on that element

#### Scenario: Attached layers that are not ready are skipped
- **WHEN** an attached layer is not ready
- **THEN** it is not updated on any element of the pass

### Requirement: Invalid attached-layer targets are rejected
The main loop SHALL raise an error when a geometry layer provides an object to update for attached layers that is not a 3D object.

#### Scenario: Non-3D object provided for attached layers
- **WHEN** a geometry layer returns a non-3D object as an element to update for its attached layers
- **THEN** the update pass raises an error
