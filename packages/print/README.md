# @pwe/print

Builds the dimensions printout PDF (pdf-lib), used by the app's Print window
and the connector's `get_dimensions_printout` tool.

- `buildDimensionsPdf(walls, posters, placementsByWall, lengthMode, options)`:
  one page per wall. Pass `options.wallPictures` (wall id to JPEG) for the
  color version, and `options.dimensions: false` to print only each wall's
  picture, scaled to fill the page.
- `wallDimensionRows(...)`: the same table as text.
- `printoutFileName(projectName, { color, dimensions })`.
