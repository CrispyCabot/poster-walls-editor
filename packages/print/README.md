# @pwe/print

Builds the dimensions printout PDF (pdf-lib), used by the app's Print buttons
and the connector's `get_dimensions_printout` tool.

- `buildDimensionsPdf(walls, posters, placementsByWall, lengthMode, options)`:
  one page per wall. Pass `options.wallPictures` (wall id to JPEG) for the
  color version.
- `wallDimensionRows(...)`: the same table as text.
- `dimensionsFileName(projectName, color)`.
