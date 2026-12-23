"""One active plan per anonymous session, plus an owner-scoped activity ledger."""

import os
from pathlib import Path

from sqlalchemy import (
    JSON,
    Column,
    Date,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    create_engine,
    event,
    select,
)

from .models import Ledger

path = Path(
    os.getenv("HISAAB_DB", Path(__file__).resolve().parents[1] / "hisaab.sqlite3")
)
db = create_engine(
    "sqlite:///" + str(path), connect_args={"check_same_thread": False, "timeout": 10}
)
schema = MetaData()


@event.listens_for(db, "connect")
def enable_keys(conn, _):
    conn.execute("PRAGMA foreign_keys=ON")


sessions = Table(
    "sessions",
    schema,
    Column("owner", String, primary_key=True),
    Column("expires", Integer, nullable=False),
    Column("revision", Integer, nullable=False),
    Column("today", Date, nullable=False),
    Column("inputs", JSON, nullable=False),
)


def activity(name, *fields):
    return Table(
        name,
        schema,
        Column(
            "owner", ForeignKey("sessions.owner", ondelete="CASCADE"), primary_key=True
        ),
        Column("id", String, primary_key=True),
        Column("day", Date, nullable=False),
        *fields,
    )


payments = activity(
    "payments",
    Column("account", String, nullable=False),
    Column("amount", Integer, nullable=False),
)
receipts = activity("receipts")
statements = activity(
    "statements",
    Column("balance", Integer, nullable=False),
    Column("delta", Integer, nullable=False),
)


def rows(conn, table, owner):
    query = (
        select(table).where(table.c.owner == owner).order_by(table.c.day, table.c.id)
    )
    return [
        {k: v for k, v in row.items() if k != "owner"}
        for row in conn.execute(query).mappings()
    ]


def read_ledger(conn, owner, today):
    checks = rows(conn, statements, owner)
    return (
        Ledger(
            today=today,
            payments=rows(conn, payments, owner),
            received={r["id"]: r["day"] for r in rows(conn, receipts, owner)},
            adjustments={r["id"]: r["delta"] for r in checks},
        ),
        checks,
    )
