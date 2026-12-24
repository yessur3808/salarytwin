"""Rebuild state estimates with PolicyEngine-US in a Python 3.12 environment."""

from importlib.metadata import version
import gc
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


def sample_batch(status, children, batch):
    n = len(batch) * len(pay)
    codes = np.repeat(batch, len(pay))
    ages = [35] + ([34] if status == "JOINT" else []) + [8, 10][:children]
    people = {
        f"p{i}": {"age": {year: age}, "employment_income": {year: 0}}
        for i, age in enumerate(ages)
    }
    sim = Simulation(
        situation={
            "people": people,
            "households": {"h": {"members": list(people), "state_code": {year: "CA"}}},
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
    wages = np.zeros((n, len(ages)))
    wages[:, 0] = np.tile(pay, len(batch))
    sim.set_input("employment_income", year, wages.ravel())
    sim.set_input("state_code", year, codes)
    # Wage-only scenarios exclude public assistance, including the Idaho PBF exemption.
    sim.set_input("takes_up_tanf_if_eligible", year, np.zeros(n, dtype=bool))
    assert np.array_equal(sim.calculate("state_code", year).decode_to_str(), codes)
    assert np.all(sim.calculate("filing_status", year).decode_to_str() == status)
    assert np.all(sim.calculate("tax_unit_dependents", year) == children)

    def values(name):
        result = np.array(sim.calculate(name, year), dtype=float).reshape(len(batch), -1)
        assert np.isfinite(result).all()
        return result

    return (
        values("state_income_tax_before_refundable_credits"),
        values("employee_state_payroll_tax"),
    )


def simulate(status, children):
    # Limit the number of people in each vectorized run to fit hosted CI runners.
    size = len(states) // (1 + int(status == "JOINT") + children)
    batches = []
    for start in range(0, len(states), size):
        batches.append(sample_batch(status, children, list(states)[start : start + size]))
        gc.collect()
    return tuple(np.concatenate(parts) for parts in zip(*batches))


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


income, payroll = simulate("SINGLE", 0)
output = {
    code: dict(name=name, income=compress(income[i]), payroll=compress(payroll[i]))
    for i, (code, name) in enumerate(states.items())
}
# Each household has a single wage earner. Payroll uses that employee's full wages.
for status, prefix in [("JOINT", "joint"), ("HEAD_OF_HOUSEHOLD", "head")]:
    for children in range(0 if prefix == "joint" else 1, 3):
        key = prefix + str(children)
        print("Sampling", key, flush=True)
        taxes, contributions = simulate(status, children)
        assert np.allclose(contributions, payroll, atol=0.01)
        for i, code in enumerate(states):
            output[code][key] = compress(taxes[i])

# Compare all sampled incomes before publishing new model results.
assert output.keys() == previous.keys()
for code, data in output.items():
    assert data["name"] == previous[code]["name"]
    assert data.keys() == previous[code].keys()
    for field in data.keys() - {"name"}:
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
