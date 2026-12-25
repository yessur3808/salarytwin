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


def series(measure, household, wage=""):
    code = f".{measure}.XDC.{household}.{wage}._Z.A"
    name = "gross" if measure == "GWE" else f"{measure}-{household}-"
    offset = 0
    while True:
        url = dataset + code + f"?observations=1&limit=1000&offset={offset}"
        page = read(name + str(offset), url)["series"]
        assert page["offset"] == offset and page["docs"]
        for doc in page["docs"]:
            dim = doc["dimensions"]
            assert dim["HOUSEHOLD_TYPE"] == household and dim["UNIT_MEASURE"] == "XDC"
            assert dim["MEASURE"] == measure and dim["INCOME_SPOUSE"] == "_Z"
            assert dim["FREQ"] == "A" and dim["INCOME_PRINCIPAL"].startswith("AW")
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
profiles = {"net": "S_C0", "joint0": "C_C0", "joint2": "C_C2", "head2": "S_C2"}
curves = {}
for country, pct, year, wage in series("GWE", "S_C0", "AW100"):
    if country in previous and years[country] <= year <= today.year:
        assert pct == 100 and wage > 0
        curves[country, year] = {"wage": wage}

# Use only pairs of observations for the same household, year and wage.
# OECD net earnings include cash transfers, which are outside payroll.
for profile, household in profiles.items():
    for measure in ("NWE", "CB"):
        for country, pct, year, amount in series(measure, household):
            table = curves.get((country, year))
            if table is None or not 50 <= pct <= 250:
                continue
            key = (profile, measure)
            if key not in table:
                table[key] = [None] * 201
            assert table[key][pct - 50] is None
            table[key][pct - 50] = amount


def complete(table):
    return all(
        (profile, measure) in table and None not in table[profile, measure]
        for profile in profiles
        for measure in ("NWE", "CB")
    )


tables = {}
for country, old in previous.items():
    valid = [y for (c, y), t in curves.items() if c == country and complete(t)]
    assert valid, f"Missing complete household data for {country}"
    year = max(valid)
    raw = curves[country, year]
    wage = raw["wage"]
    assert 0.5 < wage / old["wage"] < 2
    table = {"wage": wage}
    for profile in profiles:
        pay = []
        for i, (earnings, benefits) in enumerate(
            zip(raw[profile, "NWE"], raw[profile, "CB"], strict=True)
        ):
            gross = wage * (50 + i) / 100
            # Don't present a net subsidy as negative payroll deductions.
            assert benefits >= 0 and 0 < earnings - benefits <= gross * 1.5
            net = round(min(earnings - benefits, gross), 2)
            if profile in old:
                old_share = old[profile][i] / (old["wage"] * (50 + i) / 100)
                assert abs(net / gross - old_share) < 0.1, (country, profile, year, i)
            pay.append(net)
        assert 0 < pay[-1] - pay[-11] <= wage * 0.1 + 0.01, (country, profile)
        table[profile] = pay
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
