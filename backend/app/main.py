"""Same-origin HTTP boundary. Mutations return a complete, consistent dashboard."""

import hashlib
import os
import secrets
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, Depends, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select, text

from .database import db, payments, read_ledger, receipts, schema, sessions, statements
from .demo import example
from .engine import calculate
from .models import Data, Day, Inputs, Key, Ledger, Money, Payment, Plan

production = os.getenv("APP_ENV") == "production"
dist = Path(__file__).resolve().parents[2] / "frontend" / "dist"
lifetime = 24 * 3600


@asynccontextmanager
async def lifespan(app):
    schema.create_all(db)
    yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


class Receipt(Data):
    id: Key
    day: Day


class Statement(Data):
    id: Key
    balance: Money


class Snapshot(Statement):
    day: Day
    delta: int


class Clock(Data):
    day: Day


class Dashboard(Data):
    inputs: Inputs
    ledger: Ledger
    plan: Plan
    checks: list[Snapshot]
    revision: int
    score: int = 684
    name: str = "Neha"


@app.middleware("http")
async def safety(request: Request, call_next):
    if request.method not in ("GET", "HEAD"):
        if (
            request.headers.get("x-hisaab") != "1"
            or request.headers.get("sec-fetch-site") == "cross-site"
        ):
            return JSONResponse(
                {"detail": "Use the Hisaab app to submit changes."}, 403
            )
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'"
    )
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    error = exc.errors()[0]
    field = " / ".join(map(str, error["loc"][1:]))
    return JSONResponse(
        {"detail": (field + " " + error["msg"]).replace("Value error, ", "").strip()},
        422,
    )


@app.exception_handler(ValueError)
async def invalid_plan(request, exc):
    return JSONResponse({"detail": str(exc)}, 422)


def digest(raw):
    return hashlib.sha256(raw.encode()).hexdigest()


class Workspace:
    def __init__(self, conn, row):
        self.conn = conn
        self.owner = row.owner
        self.inputs = Inputs.model_validate(row.inputs)
        self.today = row.today
        self.revision = row.revision

    def view(self, proposed=None):
        inputs = proposed or self.inputs
        ledger, checks = read_ledger(self.conn, self.owner, self.today)
        for inc in self.inputs.incomes:
            if inc.id in ledger.received and inc not in inputs.incomes:
                raise ValueError("Undo the receipt before editing confirmed income.")
        for account in self.inputs.accounts:
            if account.id in ledger.adjustments or any(
                p.account == account.id for p in ledger.payments
            ):
                if not any(
                    a.id == account.id and a.kind == account.kind
                    for a in inputs.accounts
                ):
                    raise ValueError(
                        "Remove related activity before removing this account."
                    )
        return Dashboard(
            inputs=inputs,
            ledger=ledger,
            checks=checks,
            revision=self.revision,
            plan=calculate(inputs, ledger),
        )

    def save(self, proposed=None):
        view = self.view(proposed)
        view.revision += 1
        self.conn.execute(
            sessions.update()
            .where(sessions.c.owner == self.owner)
            .values(
                inputs=view.inputs.model_dump(mode="json"),
                today=self.today,
                revision=view.revision,
            )
        )
        return view

    def remove(self, table, key):
        deleted = self.conn.execute(
            table.delete().where(table.c.owner == self.owner, table.c.id == key)
        )
        if not deleted.rowcount:
            raise HTTPException(404, "Record not found.")


def workspace(request: Request):
    owner = digest(request.cookies.get("hisaab", ""))
    write = request.method != "GET" and request.url.path != "/api/plans/preview"
    with db.begin() as conn:
        conn.exec_driver_sql("BEGIN IMMEDIATE" if write else "BEGIN")
        row = conn.execute(select(sessions).where(sessions.c.owner == owner)).first()
        if not row or row.expires <= time.time():
            raise HTTPException(401, "Demo session expired. Start a fresh demo.")
        if write and request.headers.get("if-match") != str(row.revision):
            raise HTTPException(
                409, "This plan has changed. Refresh before trying again."
            )
        yield Workspace(conn, row)


Scope = Annotated[Workspace, Depends(workspace, scope="function")]


@app.get("/api/health")
def health():
    with db.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok"}


@app.post("/api/demo/start", status_code=201)
def start(response: Response) -> Dashboard:
    token = secrets.token_urlsafe(32)
    owner = digest(token)
    inputs = example()
    with db.begin() as conn:
        conn.execute(sessions.delete().where(sessions.c.expires <= time.time()))
        conn.execute(
            sessions.insert().values(
                owner=owner,
                expires=int(time.time()) + lifetime,
                revision=1,
                today=Ledger().today,
                inputs=inputs.model_dump(mode="json"),
            )
        )
    response.set_cookie(
        "hisaab",
        token,
        max_age=lifetime,
        httponly=True,
        secure=production,
        samesite="strict",
        path="/api",
    )
    return Dashboard(
        inputs=inputs,
        ledger=Ledger(),
        checks=[],
        revision=1,
        plan=calculate(inputs, Ledger()),
    )


@app.delete("/api/session", status_code=204)
def logout(ws: Scope, response: Response):
    ws.conn.execute(sessions.delete().where(sessions.c.owner == ws.owner))
    response.delete_cookie("hisaab", path="/api")


@app.post("/api/demo/reset")
def reset(ws: Scope) -> Dashboard:
    for table in (payments, receipts, statements):
        ws.conn.execute(table.delete().where(table.c.owner == ws.owner))
    ws.today = Ledger().today
    return ws.save(example())


@app.get("/api/session")
def resume(request: Request) -> Dashboard | None:
    owner = digest(request.cookies.get("hisaab", ""))
    with db.begin() as conn:
        conn.exec_driver_sql("BEGIN")
        row = conn.execute(select(sessions).where(sessions.c.owner == owner)).first()
        if row and row.expires > time.time():
            return Workspace(conn, row).view()
        return None


@app.get("/api/dashboard")
def dashboard(ws: Scope) -> Dashboard:
    return ws.view()


@app.post("/api/plans/preview")
def preview(inputs: Inputs, ws: Scope) -> Dashboard:
    return ws.view(inputs)


@app.post("/api/plans")
def save(inputs: Inputs, ws: Scope) -> Dashboard:
    return ws.save(inputs)


@app.put("/api/date")
def change_date(clock: Clock, ws: Scope) -> Dashboard:
    if any(s.day > clock.day for s in ws.view().checks):
        raise ValueError("Remove later statement checks first.")
    ws.today = clock.day
    return ws.save()


@app.post("/api/income/confirm")
def confirm(item: Receipt, ws: Scope) -> Dashboard:
    if item.id in ws.view().ledger.received:
        raise HTTPException(409, "Income already received.")
    ws.conn.execute(receipts.insert().values(owner=ws.owner, **item.model_dump()))
    return ws.save()


@app.delete("/api/income/{key}")
def undo_income(key: str, ws: Scope) -> Dashboard:
    ws.remove(receipts, key)
    return ws.save()


@app.post("/api/payments", status_code=201)
def record(item: Payment, ws: Scope) -> Dashboard:
    if any(p.id == item.id for p in ws.view().ledger.payments):
        raise HTTPException(409, "Payment already recorded.")
    ws.conn.execute(payments.insert().values(owner=ws.owner, **item.model_dump()))
    return ws.save()


@app.put("/api/payments/{key}")
def edit_payment(key: str, item: Payment, ws: Scope) -> Dashboard:
    if key != item.id:
        raise HTTPException(422, "Payment IDs must match.")
    ws.remove(payments, key)
    ws.conn.execute(payments.insert().values(owner=ws.owner, **item.model_dump()))
    return ws.save()


@app.delete("/api/payments/{key}")
def remove_payment(key: str, ws: Scope) -> Dashboard:
    ws.remove(payments, key)
    return ws.save()


@app.put("/api/statements")
def reconcile(item: Statement, ws: Scope) -> Dashboard:
    card = next(
        (a for a in ws.inputs.accounts if a.id == item.id and a.kind == "card"), None
    )
    if not card:
        raise HTTPException(404, "Card not found.")
    paid = sum(p.amount for p in ws.view().ledger.payments if p.account == item.id)
    ws.conn.execute(
        statements.delete().where(
            statements.c.owner == ws.owner, statements.c.id == item.id
        )
    )
    ws.conn.execute(
        statements.insert().values(
            owner=ws.owner,
            day=ws.today,
            delta=item.balance - card.balance + paid,
            **item.model_dump()
        )
    )
    return ws.save()


@app.delete("/api/statements/{key}")
def undo_check(key: str, ws: Scope) -> Dashboard:
    ws.remove(statements, key)
    return ws.save()


if (dist / "assets").exists():
    app.mount("/assets", StaticFiles(directory=dist / "assets"))


@app.get("/payday.png")
def cover_art():
    return FileResponse(dist / "payday.png")


@app.get("/{path:path}", include_in_schema=False)
def frontend(path: str):
    if path not in {"", "overview", "planner", "payday", "accounts", "history"}:
        raise HTTPException(404, "Page not found.")
    if not (dist / "index.html").exists():
        raise HTTPException(503, "Build the frontend first.")
    return FileResponse(dist / "index.html", headers={"Cache-Control": "no-cache"})
