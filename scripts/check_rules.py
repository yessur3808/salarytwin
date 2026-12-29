"""Signal tax years that need an official-source review, independently of data refreshes."""

import argparse
import json
from datetime import date
from pathlib import Path

from world_sources import changes

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument(
    "--allow-taxatlas-403", action="store_true",
    help="Warn when TaxAtlas denies access to a hosted runner. All other checks remain required.",
)
args = parser.parse_args()
today = date.today()
data = Path("src/data")
rules = json.loads((data / "rules.json").read_text())
years = json.loads((data / "years.json").read_text())
due = [
    code for code, rule in rules.items() if today >= date.fromisoformat(rule["expires"])
]
due += [
    code for code, year in years.items() if code not in rules and today.year > year + 1
]
# New national profiles need an annual review even for places with no bulk feed.
if today.year > 2026:
    due.append("world.json")
changed = changes(allow_taxatlas_403=args.allow_taxatlas_403)
if changed:
    due.append("changed public data for " + ", ".join(changed))
if due:
    raise SystemExit("Review tax sources for " + ", ".join(due) + ". See README.md.")
print("No tax-year reviews overdue.")
