"""Compare public source tables with the last reviewed values. Never change tax rules."""

import json
from hashlib import sha256
from pathlib import Path
from subprocess import check_output


def read(url):
    return json.loads(check_output(["curl", "-fsSL", "--max-time", "45", "--retry", "2", url]))


def fingerprint(row):
    value = json.dumps(row, sort_keys=True, separators=(",", ":"))
    return sha256(value.encode()).hexdigest()[:20]


def snapshot():
    rules = json.loads(Path("src/data/world.json").read_text())
    api = read("https://allcountrytaxcalculator.com/api/countries.json")
    tables = {r["code"]: r for r in api["countries"].values()}
    atlas = read("https://taxatlas.io/data/taxatlas-tax-rates.json")
    countries = {r["iso2"]: r for r in atlas["countries"]}
    result = {}
    for code, rule in rules.items():
        if rule["source"] == "actc":
            result[code] = fingerprint([api["taxYear"], tables[code]])
        elif "atlas" in rule:
            row = countries[code]
            result[code] = fingerprint([
                row["currency"], row["tax_year"], row["income_tax_brackets"],
                row["social_security_employee"],
            ])
    return result


def changes():
    reviewed = json.loads(Path("scripts/world-sources.json").read_text())
    current = snapshot()
    return sorted(k for k in current.keys() | reviewed.keys() if current.get(k) != reviewed.get(k))


if __name__ == "__main__":
    print(json.dumps(snapshot(), indent=2))
