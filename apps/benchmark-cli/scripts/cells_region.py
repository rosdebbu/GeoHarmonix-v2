# usage: python cells_region.py west south east north out.json   (H3 level-6 cell centres in a box)
import json, sys, h3
w, s, e, n = map(float, sys.argv[1:5])
poly = h3.LatLngPoly([(s, w), (s, e), (n, e), (n, w)])
cells = h3.polygon_to_cells(poly, 6)
json.dump([list(h3.cell_to_latlng(c)) for c in cells], open(sys.argv[5], "w"))
print(len(cells), "cells in box")
