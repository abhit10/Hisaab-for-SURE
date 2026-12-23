"""Public contracts. All money is integer paise, rates are basis points."""

from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Money = Annotated[int, Field(strict=True, ge=0, le=10**12)]
Positive = Annotated[int, Field(strict=True, gt=0, le=10**12)]
Key = Annotated[str, Field(pattern=r"^[a-zA-Z0-9_-]{1,48}$")]
Label = Annotated[str, Field(min_length=1, max_length=32, pattern=r"^[^<>\r\n]+$")]
Day = Annotated[date, Field(ge=date(2026, 7, 1), le=date(2026, 7, 31))]


class Data(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Account(Data):
    id: Key
    name: Label
    kind: Literal["card", "loan"]
    due: Day
    minimum: Money
    balance: Money = 0
    limit: Money = 0
    apr: Annotated[int, Field(strict=True, ge=0, le=100000)] = 0

    @model_validator(mode="after")
    def check_amounts(self):
        if self.kind == "card":
            if not self.limit:
                raise ValueError("Card limit must be positive.")
            if self.minimum > self.balance:
                raise ValueError("Minimum exceeds the opening balance.")
        elif not self.minimum or self.balance or self.limit or self.apr:
            raise ValueError("Enter only a positive EMI for a loan.")
        return self


class Income(Data):
    id: Key
    name: Label
    amount: Positive
    day: Day


class Inputs(Data):
    salary: Money
    essentials: Money
    buffer: Money
    opening: Money
    accounts: list[Account] = Field(max_length=40)
    incomes: list[Income] = Field(max_length=30)

    @model_validator(mode="after")
    def check_inputs(self):
        entries = self.accounts + self.incomes
        if len({a.id for a in entries}) != len(entries):
            raise ValueError("Duplicate account or income ID.")
        if self.essentials + self.buffer > self.salary:
            raise ValueError("Essentials and buffer exceed take-home income.")
        if self.budget > self.salary - self.essentials - self.buffer:
            raise ValueError(
                "Opening cash plus contributions exceed the repayment budget."
            )
        return self

    @property
    def budget(self):
        return self.opening + sum(item.amount for item in self.incomes)


class Payment(Data):
    id: Key
    account: Key
    day: Day
    amount: Positive


class Ledger(Data):
    today: Day = date(2026, 7, 1)
    received: dict[Key, Day] = {}
    payments: list[Payment] = []
    # Net change from statement differences. Never treated as a cash payment.
    adjustments: dict[Key, int] = {}


class Event(Data):
    id: Key
    day: Day
    name: str
    amount: int
    remaining: int
    income: bool


class Position(Data):
    id: Key
    paid: int
    required: int
    current: int
    extra: int = 0
    forecast_extra: int = 0
    projected: int
    usage: float | None = None
    projected_usage: float | None = None
    overdue: bool


class Plan(Data):
    budget: int
    cash: int
    required: int
    pending: int
    floor: int
    extra: int
    forecast: int
    gap: Event | None
    overdue: bool
    events: list[Event]
    positions: list[Position]
    original_usage: float | None
    usage: float | None
    projected_usage: float | None
    total_paid: int
    extra_paid: int
    done: int
    count: int
