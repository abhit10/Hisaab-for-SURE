"""Pure one-cycle planner. No system clock, I/O, session or score model."""

from collections import defaultdict

from .models import Event, Inputs, Ledger, Plan, Position


def ratio(balance: int, limit: int) -> float | None:
    return round(balance * 100 / limit, 1) if limit else None


def calculate(inputs: Inputs, ledger: Ledger) -> Plan:
    accounts = {a.id: a for a in inputs.accounts}
    income = {i.id: i for i in inputs.incomes}
    if not ledger.received.keys() <= income.keys():
        raise ValueError("Keep confirmed income in your plan.")
    if not ledger.adjustments.keys() <= accounts.keys():
        raise ValueError("Keep reconciled cards in your plan.")

    # Replay cleared transactions. A confirmed receipt is usable on its actual day.
    settled = [(day, 0, income[key].amount) for key, day in ledger.received.items()]
    paid = defaultdict(int)
    for payment in ledger.payments:
        if payment.account not in accounts:
            raise ValueError("Keep accounts with payments in your plan.")
        paid[payment.account] += payment.amount
        settled.append((payment.day, 1, -payment.amount))
    cash = inputs.opening
    for day, _, change in sorted(settled):
        if day > ledger.today:
            raise ValueError("Choose a date on or after the latest recorded activity.")
        cash += change
        if cash < 0:
            raise ValueError("Insufficient confirmed cash on the payment date.")

    positions = {}
    upcoming = []
    for a in inputs.accounts:
        current = (a.balance if a.kind == "card" else a.minimum) - paid[a.id]
        current += ledger.adjustments.get(a.id, 0)
        if current < 0:
            raise ValueError(f"Payment exceeds the balance on {a.name}.")
        required = min(current, max(0, a.minimum - paid[a.id]))
        positions[a.id] = Position(
            id=a.id,
            paid=paid[a.id],
            current=current,
            required=required,
            overdue=required > 0 and a.due < ledger.today,
            projected=current,
            usage=ratio(current, a.limit),
        )
        if required:
            upcoming.append((a.due, 0, a.id, a.name, -required))

    # Expected income clears AFTER same-day bills. Missed income is excluded.
    for item in inputs.incomes:
        if item.id not in ledger.received and item.day >= ledger.today:
            upcoming.append((item.day, 1, item.id, item.name, item.amount))

    floor = running = cash
    events = []
    gap = None
    for day, incoming, key, name, amount in sorted(upcoming):
        running += amount
        floor = min(floor, running)
        event = Event(
            day=day,
            income=bool(incoming),
            id=key,
            name=name,
            amount=amount,
            remaining=running,
        )
        events.append(event)
        if running < 0 and gap is None:
            gap = event

    cards = sorted(
        (a for a in inputs.accounts if a.kind == "card"),
        key=lambda a: (-a.apr, a.due, a.id),
    )
    overdue = any(p.overdue for p in positions.values())
    blocked = gap is not None or overdue
    # The smallest prefix balance caps a payment today. The final balance
    # describes a conditional month-end split only if all contributions clear.
    today_left = 0 if blocked else floor
    future_left = 0 if blocked else running
    for card in cards:
        p = positions[card.id]
        capacity = p.current - p.required
        p.extra = min(today_left, capacity)
        p.forecast_extra = min(future_left, capacity)
        today_left -= p.extra
        future_left -= p.forecast_extra
        if not blocked:
            p.projected -= p.required + p.forecast_extra
        p.projected_usage = ratio(p.projected, card.limit)

    total_limit = sum(c.limit for c in cards)
    rows = list(positions.values())
    return Plan(
        budget=inputs.budget,
        cash=cash,
        floor=floor,
        events=events,
        gap=gap,
        overdue=overdue,
        positions=rows,
        required=sum(p.required for p in rows),
        pending=sum(e.amount for e in events if e.income),
        extra=sum(p.extra for p in rows),
        forecast=sum(p.forecast_extra for p in rows),
        original_usage=ratio(sum(c.balance for c in cards), total_limit),
        usage=ratio(sum(positions[c.id].current for c in cards), total_limit),
        projected_usage=ratio(
            sum(positions[c.id].projected for c in cards), total_limit
        ),
        total_paid=sum(p.paid for p in rows),
        extra_paid=sum(max(0, paid[a.id] - a.minimum) for a in cards),
        count=sum(a.minimum > 0 for a in inputs.accounts),
        done=sum(
            a.minimum > 0 and not positions[a.id].required for a in inputs.accounts
        ),
    )
