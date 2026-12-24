"""Extract domestic adult income cutoffs from WID.world. Optional raw cache directory."""
import csv
import io
import json
import math
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

path = Path("src/data/percentiles.json")
old = json.loads(path.read_text()) if path.exists() else {}
places = re.findall(r"\['([A-Z]{2})', '[A-Z]{3}', '[^']+', '([A-Z]{3})'", Path("src/finance.ts").read_text())
cache = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if cache:
    cache.mkdir(parents=True, exist_ok=True)


def read(code, table):
    name = code + ("-meta" if table == "metadata" else "") + ".csv"
    file = cache / name if cache else None
    if file and file.exists():
        return file.read_bytes()
    url = f"https://wid.world/bulk_download/WID_{table}_{code}.csv"
    with urlopen(url, timeout=150) as response:
        data = response.read()
    if file:
        file.write_bytes(data)
    return data


def load(place):
    code, currency = place
    meta = csv.DictReader(io.StringIO(read(code, "metadata").decode("utf-8-sig")), delimiter=";")
    unit = next((r["unit"] for r in meta if r["variable"] == "tptinc992j"), None)
    if unit != currency:
        print(code, "Unexpected unit", unit, flush=True)
        return code, None
    years = {}
    for line in read(code, "data").splitlines():
        if not line.startswith((code + ";tptinc992j;p").encode()):
            continue
        _, _, group, year, value, *_ = line.split(b";")
        if re.fullmatch(rb"p[1-9][0-9]?p100", group):
            years.setdefault(int(year), {})[int(group[1:-4])] = float(value)
    for year in sorted(years, reverse=True):
        cuts = years[year]
        if len(cuts) == 99 and year >= 2020:
            values = [round(cuts[p], 2) for p in range(1, 100)]
            if (
                not all(math.isfinite(v) for v in values)
                or not all(a <= b for a, b in zip(values, values[1:]))
                or values[49] <= 0
            ):
                print(code, "invalid thresholds", year, flush=True)
                continue
            print(code, year, values[49], values[-1], flush=True)
            return code, dict(year=year, currency=currency, cuts=values)
    print(code, "missing", sorted(years)[-2:], flush=True)
    return code, None


with ThreadPoolExecutor(max_workers=3) as pool:
    result = {k: v for k, v in pool.map(load, places) if v}
assert result.keys() == dict(places).keys() and old.keys() <= result.keys()
for code, data in old.items():
    assert result[code]["year"] >= data["year"], code
    ratio = result[code]["cuts"][49] / data["cuts"][49]
    assert 0.5 < ratio < 2, f"Review {code} median income change"
path.write_text("{\n" + ",\n".join(f'  "{k}": ' + json.dumps(v) for k, v in result.items()) + "\n}\n")
