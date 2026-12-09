"""Run with the Home Decision File virtualenv, from the Stay & Own repo root."""
import json
from itertools import product
from pathlib import Path

from ra.costs.model import Inputs, run


def scenario(discount, rate, deposit, rent):
    price = 500_000 * (100 - discount) / 100
    model = run(Inputs(price=price, deposit=deposit, property_kind="flat",
                       first_time_buyer=True, mortgage_rate=rate / 100,
                       rent_monthly=rent, term_years=25))
    horizons = []
    for year in (5, 10):
        row = model["at"][year]["central"]
        horizons.append({key: round(row[key], 2) for key in
                         ("year", "loan_repaid", "price_growth_gain", "mortgage_balance",
                          "own_net_cost", "rent_net_cost")})
    return {"discount": discount, "rate": rate, "deposit": deposit, "rent": rent,
            "price": price, "upfront": model["cash_day_one"]["total"],
            "monthly": round(model["month_one"]["owning_total"], 2),
            "payment": round(model["monthly_payment"], 2), "years": horizons}


rows = [scenario(*args) for args in product((0, 5, 10), (4, 5, 6), (90000, 120000), (1500, 1800, 2100))]
fixture = next(r for r in rows if (r["discount"], r["rate"], r["deposit"], r["rent"]) == (10, 5, 90000, 1800))
assert fixture["upfront"] == 101142 and fixture["monthly"] == 2292.02
assert fixture["years"][1]["loan_repaid"] == 93871.89
Path("apps/web/app/renter/estimate/scenarios.json").write_text(json.dumps(rows, indent=2) + "\n")
