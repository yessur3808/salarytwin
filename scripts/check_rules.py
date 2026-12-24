"""Signal tax years that need an official-source review, independently of data refreshes."""

import json
from datetime import date
from pathlib import Path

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
if due:
    raise SystemExit("Review tax sources for " + ", ".join(due) + ". See README.md.")
print("No tax-year reviews overdue.")
