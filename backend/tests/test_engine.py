from datetime import date

import pytest
from pydantic import ValidationError

from app.demo import example
from app.engine import calculate
from app.models import Inputs, Ledger, Payment


def day(n):
    return date(2026, 7, n)


def pay(account, rupees, n):
    return Payment(
        id=account + str(n), account=account, day=day(n), amount=rupees * 100
    )


def test_baseline():
    data = example()
    plan = calculate(data, Ledger())
    assert plan.extra == 0 and plan.gap is None
    assert [e.remaining for e in plan.events] == [200000, 0, 1000000, 900000]
    assert plan.forecast == 900000
    assert plan.usage == 50 and plan.projected_usage == 38
    assert [p.projected_usage for p in plan.positions] == [None, 52.5, 28.3]
    assert data == example()


@pytest.mark.parametrize("when", [15, 16])
def test_due_before_unconfirmed_salary(when):
    data = example()
    data.incomes[0].day = day(when)
    result = calculate(data, Ledger())
    assert result.gap.day == day(15) and result.gap.id == "b"
    assert result.gap.remaining == -100000
    assert result.forecast == result.extra == 0


@pytest.mark.parametrize(
    "cash,amount,first", [(10000, 0, None), (9999, 1, 8), (7200, 800, 5), (0, 8000, 5)]
)
def test_shortages(cash, amount, first):
    data = example()
    data.opening = cash * 100
    result = calculate(data, Ledger())
    if first:
        assert result.gap.day == day(first) and result.gap.remaining == -100 * amount
    else:
        assert result.floor == 0 and result.gap is None


def cleared():
    return Ledger(
        today=day(10),
        received={"pay": day(10)},
        payments=[pay("car", 8000, 5), pay("a", 2000, 8)],
    )


def test_confirmed():
    result = calculate(example(), cleared())
    assert result.extra == 900000 and result.cash == 1000000
    assert result.required == 100000 and result.done == 2
    assert result.positions[1].extra == 900000
    assert [p.projected for p in result.positions[1:]] == [2100000, 1700000]


def test_completed():
    ledger = cleared()
    ledger.payments.extend([pay("a", 9000, 10), pay("b", 1000, 10)])
    result = calculate(example(), ledger)
    assert result.cash == result.required == result.extra == 0
    assert result.done == 3 and result.usage == 38 and result.extra_paid == 900000
    assert result.total_paid == 2000000
    assert [p.paid for p in result.positions] == [800000, 1100000, 100000]


def test_unconfirmed():
    ledger = cleared()
    ledger.received = {}
    assert calculate(example(), ledger).extra == 0
    ledger.today = day(11)
    assert calculate(example(), ledger).gap.id == "b"


def test_overdue():
    result = calculate(example(), Ledger(today=day(10), received={"pay": day(10)}))
    assert result.overdue and not result.extra and not result.forecast


def test_partial():
    result = calculate(example(), Ledger(payments=[pay("a", 500, 1)]))
    assert result.cash == 950000 and result.positions[1].required == 150000
    assert result.positions[1].current == 3150000 and result.forecast == 900000


def test_multiple_incomes_and_prefix_minimum():
    data = example().model_dump()
    data["opening"] += 123
    data["incomes"][0]["amount"] -= 100123
    data["incomes"].append(dict(id="two", day=day(17), name="Second", amount=100000))
    result = calculate(Inputs(**data), Ledger())
    assert result.extra == 123 and result.forecast == 900000


@pytest.mark.parametrize("rate,split", [(4200, [900000, 0]), (4500, [0, 900000])])
def test_avalanche_and_earlier_due_tie(rate, split):
    data = example()
    data.accounts[2].apr = rate
    assert [p.extra for p in calculate(data, cleared()).positions[1:]] == split


def test_cap_and_redirect():
    data = example()
    data.accounts[1].balance = 300000
    data.accounts[2].balance = 200000
    result = calculate(data, cleared())
    assert [p.extra for p in result.positions] == [0, 100000, 100000]
    assert result.projected_usage == 0


def test_fully_paid_and_no_limits():
    data = example()
    data.accounts = []
    result = calculate(data, Ledger())
    assert result.usage is None and result.extra == 0
    data = example()
    data.accounts[1].balance = data.accounts[1].minimum = 0
    assert calculate(data, Ledger()).positions[1].forecast_extra == 0


@pytest.mark.parametrize(
    "field,value",
    [
        ("limit", 0),
        ("limit", -1),
        ("minimum", 4000000),
        ("balance", 4.5),
        ("apr", -1),
        ("due", "2026-08-01"),
    ],
)
def test_invalid_card(field, value):
    data = example().model_dump()
    data["accounts"][1][field] = value
    with pytest.raises(ValidationError):
        Inputs(**data)


def test_budget_and_missing_values():
    with pytest.raises(ValidationError):
        Inputs()
    with pytest.raises(ValidationError):
        Inputs(**{**example().model_dump(), "buffer": 500001})


def test_backdated_payment_cannot_use_later_salary():
    ledger = cleared()
    ledger.payments.append(pay("b", 1, 9))
    with pytest.raises(ValueError, match="Insufficient"):
        calculate(example(), ledger)
