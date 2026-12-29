"""Compare public source tables with the last reviewed values. Never change tax rules."""

import json
from hashlib import sha256
from pathlib import Path
from subprocess import check_output

ACTC = "https://allcountrytaxcalculator.com/api/countries.json"
ATLAS = "https://taxatlas.io/data/taxatlas-tax-rates.json"


class FeedForbidden(RuntimeError):
    pass


def read(url):
    # Keep the status separate from the body. curl -f uses exit 22 for all HTTP errors.
    response = check_output([
        "curl", "-sSL", "--max-time", "45", "--retry", "2",
        "--user-agent", "SalaryTwin/1.0 (+https://github.com/yessur3808/salarytwin)",
        "--header", "Accept: application/json", "--write-out", "\\n%{http_code}", url,
    ])
    body, _, status = response.rpartition(b"\n")
    if status == b"403":
        raise FeedForbidden(f"HTTP 403 from {url}")
    if status != b"200":
        raise RuntimeError(f"HTTP {status.decode()} from {url}")
    return json.loads(body)


def fingerprint(row):
    value = json.dumps(row, sort_keys=True, separators=(",", ":"))
    return sha256(value.encode()).hexdigest()[:20]


def collect(*, allow_taxatlas_403=False):
    rules = json.loads(Path("src/data/world.json").read_text())
    api = read(ACTC)
    tables = {r["code"]: r for r in api["countries"].values()}
    result = {
        code: fingerprint([api["taxYear"], tables[code]])
        for code, rule in rules.items() if rule["source"] == "actc"
    }
    atlas_codes = {k for k, rule in rules.items() if "atlas" in rule} - result.keys()
    try:
        atlas = read(ATLAS)
    except FeedForbidden as error:
        if not allow_taxatlas_403:
            raise
        print(
            f"::warning title=Partial tax review::{error}. "
            f"Skipped {len(atlas_codes)} TaxAtlas records. "
            "Run python3 scripts/check_rules.py locally for a full review."
        )
        return result, atlas_codes

    countries = {r["iso2"]: r for r in atlas["countries"]}
    for code in atlas_codes:
        row = countries[code]
        result[code] = fingerprint([
            row["currency"], row["tax_year"], row["income_tax_brackets"],
            row["social_security_employee"],
        ])
    return result, set()


def changes(*, allow_taxatlas_403=False):
    reviewed = json.loads(Path("scripts/world-sources.json").read_text())
    current, skipped = collect(allow_taxatlas_403=allow_taxatlas_403)
    print(f"Compared {len(current)} source records. Skipped {len(skipped)}.")
    codes = (current.keys() | reviewed.keys()) - skipped
    return sorted(k for k in codes if current.get(k) != reviewed.get(k))


if __name__ == "__main__":
    # Never emit a partial baseline, even on a runner denied access to a feed.
    snapshot, _ = collect()
    print(json.dumps(snapshot, indent=2, sort_keys=True))
