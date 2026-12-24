"""Refresh complete OECD observations and dated reference rates. Optional response cache for tests."""

import json
import math
import sys
import time
from datetime import date, timedelta
from pathlib import Path
from urllib.request import urlopen

out = Path("src/data")
cache = Path(sys.argv[1]) if len(sys.argv) > 1 else None
dataset = (
    "https://api.db.nomics.world/v22/series/OECD/DSD_TAX_WAGES_DECOMP@DF_TW_DECOMP/"
)
today = date.today()


def read(key, url):
    file = cache / (key + ".json") if cache else None
    if file and file.exists():
        return json.loads(file.read_text())
    print("Fetching", key, flush=True)
    for retry in range(3):
        try:
            with urlopen(url, timeout=150) as response:
                data = json.load(response)
            break
        except (OSError, ValueError):
            if retry == 2:
                raise
            time.sleep(5 * (retry + 1))
    if file:
        file.write_text(json.dumps(data))
    return data


def series(name, code):
    offset = 0
    while True:
        url = dataset + code + f"?observations=1&limit=1000&offset={offset}"
        page = read(name + str(offset), url)["series"]
        assert page["offset"] == offset and page["docs"]
        for doc in page["docs"]:
            dim = doc["dimensions"]
            assert dim["HOUSEHOLD_TYPE"] == "S_C0" and dim["UNIT_MEASURE"] == "XDC"
            for year, value in zip(doc["period"], doc["value"], strict=True):
                if isinstance(value, (int, float)) and math.isfinite(value):
                    yield (
                        dim["REF_AREA"],
                        int(dim["INCOME_PRINCIPAL"][2:]),
                        int(year),
                        value,
                    )
        offset += len(page["docs"])
        if offset >= page["num_found"]:
            return


previous = json.loads((out / "oecd.json").read_text())
years = json.loads((out / "years.json").read_text())
curves = {}
for country, pct, year, wage in series("gross", ".GWE.XDC.S_C0.AW100._Z.A"):
    if country in previous and years[country] <= year <= today.year:
        assert pct == 100 and wage > 0
        curves[country, year] = dict(wage=wage, net=[None] * 201)
for country, pct, year, net in series("net", ".NWE.XDC.S_C0.._Z.A"):
    if (country, year) in curves and 50 <= pct <= 250:
        table = curves[country, year]
        assert table["net"][pct - 50] is None
        table["net"][pct - 50] = round(net, 2)

tables = {}
for country, old in previous.items():
    year = max(
        y for (c, y), t in curves.items() if c == country and None not in t["net"]
    )
    table = curves[country, year]
    for i, net in enumerate(table["net"]):
        gross = table["wage"] * (50 + i) / 100
        assert 0 < net <= gross + 0.01, (country, year, i)
        # Stop on large changes in effective deductions or possible currency redenominations.
        old_share = old["net"][i] / (old["wage"] * (50 + i) / 100)
        assert abs(net / gross - old_share) < 0.1, (country, year, i)
    assert table["net"][-1] > table["net"][-11]
    assert 0.5 < table["wage"] / old["wage"] < 2
    years[country], tables[country] = year, table

rates = json.loads((out / "rates.json").read_text())
fx = read("fx", "https://api.frankfurter.dev/v2/rates?base=EUR")
for row in fx:
    code = row["quote"]
    if code in rates:
        old = rates[code]
        assert row["base"] == "EUR" and 0 < row["rate"] < math.inf
        assert date.fromisoformat(row["date"]) <= today
        if row["date"] >= old["date"]:
            rates[code] = dict(date=row["date"], rate=row["rate"])
for code in ["USD", "GBP", "CAD", "JPY", "AUD"]:
    assert date.fromisoformat(rates[code]["date"]) >= today - timedelta(days=7), code

(out / "oecd.json").write_text(
    "{\n"
    + ",\n".join(f'  "{k}": ' + json.dumps(v) for k, v in tables.items())
    + "\n}\n"
)
for name, data in [("years", years), ("rates", rates)]:
    (out / (name + ".json")).write_text(json.dumps(data, indent=2) + "\n")
print("OECD earnings years", sorted(set(years.values())))
