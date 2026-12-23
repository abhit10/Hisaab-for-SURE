from .models import Inputs


def example() -> Inputs:
    """Fictional July budget. Essentials and the buffer split the remaining ₹40,000."""
    return Inputs(
        salary=6000000,
        essentials=3500000,
        buffer=500000,
        opening=1000000,
        accounts=[
            dict(
                id="car", name="Car loan", kind="loan", due="2026-07-05", minimum=800000
            ),
            dict(
                id="a",
                name="Card A",
                kind="card",
                due="2026-07-08",
                balance=3200000,
                limit=4000000,
                minimum=200000,
                apr=4200,
            ),
            dict(
                id="b",
                name="Card B",
                kind="card",
                due="2026-07-15",
                balance=1800000,
                limit=6000000,
                minimum=100000,
                apr=3000,
            ),
        ],
        incomes=[dict(id="pay", name="Salary", day="2026-07-10", amount=1000000)],
    )
