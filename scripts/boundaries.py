"""Rebuild the on-device lookup with pyshp 3.2 and Shapely 2.2.

Run from the repository root. Pass a directory for cached public shapefiles.
"""

import json
import sys
from pathlib import Path
from urllib.request import urlretrieve

import shapefile
from shapely.geometry import Polygon, shape
from shapely.ops import unary_union

cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)
earth = "https://naturalearth.s3.amazonaws.com/10m_cultural/ne_"
census = "https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_"
cities = {
    "2622000": "US-MI-DET",
    "2938000": "US-MO-KC",
    "2965000": "US-MO-STL",
    "3651000": "US-NY-NYC",
    "4260000": "US-PA-PHL",
}
boundaries = {}


def layer(name, url):
    file = cache / (name + ".zip")
    if not file.exists():
        urlretrieve(url, file)
    return shapefile.Reader(str(file))


def add(code, geometry, tolerance):
    # Store alternating longitude and latitude deltas in 1/10,000 degrees.
    area = shape(geometry.__geo_interface__).simplify(tolerance)
    for part in getattr(area, "geoms", [area]):
        if part.area < 0.00005 and code != "VA":
            continue
        rings = []
        for ring in [part.exterior, *part.interiors]:
            coords = [
                round(x * 10000) for point in list(ring.coords)[:-1] for x in point
            ]
            rings.append([x - prev for x, prev in zip(coords, [0, 0] + coords)])
        boundaries.setdefault(code, []).append(rings)


for state in sorted({code[:2] for code in cities}):
    with layer(state, census + state + "_place_500k.zip") as reader:
        for record in reader.iterRecords():
            if record.GEOID in cities:
                add(cities[record.GEOID], reader.shape(record.oid), 0.00025)
assert len(boundaries) == 5

with layer("states", census + "us_state_500k.zip") as reader:
    for record in reader.iterRecords():
        if record.STUSPS in {"GU", "AS", "PR", "VI", "MP"}:
            continue
        add(
            "US-" + record.STUSPS,
            reader.shape(record.oid),
            0.015 if record.STUSPS == "AK" else 0.002,
        )

name = "10m_admin_1_states_provinces"
with layer(name, earth + name + ".zip") as reader:
    for record in reader.iterRecords():
        if record.adm0_a3 == "CAN":
            add(
                record.iso_3166_2,
                reader.shape(record.oid),
                0.015 if record.iso_3166_2 in {"CA-NU", "CA-NT"} else 0.006,
            )
assert len(boundaries) == 69

name = "10m_admin_0_map_units"
with layer(name, earth + name + ".zip") as reader:
    for record in reader.iterRecords():
        code = record.ISO_A2_EH
        if not Path(f"src/assets/flags/{code}.svg").exists() or code in (
            "US",
            "CA",
            "HK",
        ):
            continue
        if code == "GB":
            code += "-" + record.GU_A3
        tolerance = 0.0001 if code in {"VA", "IT", "MC", "SM"} else 0.012
        if code.startswith("GB-") or code in {"SG", "BE", "LU", "NL"}:
            tolerance = 0.004
        if code == "DK":
            tolerance = 0.006
        add(code, reader.shape(record.oid), tolerance)

# Natural Earth omits parts of Hong Kong's waterfront and reclaimed land.
# Merge the 18 Home Affairs Department districts, including harbour waters.
districts = cache / "hk.json"
if not districts.exists():
    urlretrieve(
        "https://www.had.gov.hk/psi/hong-kong-administrative-boundaries/hksar_18_district_boundary.json",
        districts,
    )
features = json.loads(districts.read_text())["features"]
assert len(features) == 18
hk = unary_union([shape(f["geometry"]) for f in features])
# Discard tiny seams between adjoining districts.
add("HK", Polygon(hk.exterior), 0.00005)
assert len(boundaries["HK"]) == 1

Path("public/regions.json").write_text(
    json.dumps(boundaries, separators=(",", ":")) + "\n"
)
