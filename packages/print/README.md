# @pwe/print

Builds the dimensions printout PDF (pdf-lib), used by the app's Print window
and the connector's `get_dimensions_printout` tool.

- `buildDimensionsPdf(walls, posters, placementsByWall, lengthMode, options)`:
  one page per wall. Pass `options.wallPictures` (wall id to JPEG) for the
  color version (posters with no image get their name drawn in), and `options.dimensions: false` to print only each wall's
  picture, scaled to fill the page. Lengths are written as fractions rounded
  to `options.rounding` (16 for the nearest 1/16 inch, the default).
- `wallDimensionRows(...)`: the same table as text.
- `printoutFileName(projectName, { color, dimensions })`.
