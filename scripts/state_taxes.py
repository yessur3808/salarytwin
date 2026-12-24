"""Rebuild state estimates with PolicyEngine-US in a Python 3.12 environment."""

from importlib.metadata import version
import json
from pathlib import Path
import numpy as np
import us
from policyengine_us import Simulation

path = Path("src/data/us.json")
previous = json.loads(path.read_text())
year = int(json.loads(Path("src/data/rules.json").read_text())["USA"]["year"])
states = {s.abbr: s.name for s in us.states.STATES}
states["DC"] = "District of Columbia"
assert len(states) == 51
pay = np.r_[
    0:100000:500,
    100000:300000:1000,
    300000:1000000:5000,
    1000000:5000000:50000,
    5000000:30000001:250000,
]
n = len(states) * len(pay)
sim = Simulation(
    situation={
        "people": {"p": {"age": {year: 35}, "employment_income": {year: 0}}},
        "households": {"h": {"members": ["p"], "state_code": {year: "CA"}}},
        "axes": [
            [
                {
                    "name": "employment_income",
                    "period": year,
                    "min": 0,
                    "max": n - 1,
                    "count": n,
                }
            ]
        ],
    }
)
codes = np.repeat(list(states), len(pay))
sim.set_input("employment_income", year, np.tile(pay, len(states)))
sim.set_input("state_code", year, codes)
assert np.array_equal(sim.calculate("state_code", year).decode_to_str(), codes)


def values(name):
    result = np.array(sim.calculate(name, year), dtype=float).reshape(len(states), -1)
    assert np.isfinite(result).all()
    return result


income = values("state_income_tax_before_refundable_credits")
payroll = values("employee_state_payroll_tax")


# Omit intermediate observations if interpolating reproduces them to within 25 cents.
def compress(y):
    def sample(left, right):
        if right - left > 1:
            predicted = np.interp(pay[left:right], pay[[left, right]], y[[left, right]])
            errors = abs(y[left:right] - predicted)
            if errors.max() > 0.25:
                mid = left + int(errors.argmax())
                return sample(left, mid) + sample(mid, right)
        return [[int(pay[left]), round(float(y[left]), 2)]]

    return sample(0, len(pay) - 1) + [[int(pay[-1]), round(float(y[-1]), 2)]]


output = {}
for i, (code, name) in enumerate(states.items()):
    a, b = income[i], payroll[i]
    print(
        code,
        name,
        round(a[200], 2),
        round(b[200], 2),
        round(a.min(), 2),
        round(b.min(), 2),
        round(np.max(np.diff(a + b) / np.diff(pay)), 2),
    )
    output[code] = dict(name=name, income=compress(a), payroll=compress(b))
# Compare all sampled incomes before publishing new model results.
assert output.keys() == previous.keys()
for code, data in output.items():
    assert data["name"] == previous[code]["name"]
    for field in ("income", "payroll"):
        old = np.interp(pay, *zip(*previous[code][field]))
        new = np.interp(pay, *zip(*data[field]))
        assert new[0] == 0 and new.min() >= 0, (code, field)
        assert np.all(abs(new - old) <= 100 + 0.02 * pay), (code, field)
path.write_text(json.dumps(output, separators=(",", ":")) + "\n")
Path("src/data/state-model.json").write_text(
    json.dumps(
        {
            "year": year,
            "policyengine-us": version("policyengine-us"),
            "policyengine-core": version("policyengine-core"),
            "us": version("us"),
        },
        indent=2,
    )
    + "\n"
)
