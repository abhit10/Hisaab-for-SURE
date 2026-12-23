import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app import main


@pytest.fixture
def client(tmp_path, monkeypatch):
    engine = create_engine("sqlite:///" + str(tmp_path / "test.sqlite"))
    monkeypatch.setattr(main, "db", engine)
    with TestClient(main.app, headers={"X-Hisaab": "1"}) as c:
        assert c.post("/api/demo/start").status_code == 201
        yield c
    engine.dispose()


def view(client):
    return client.get("/api/dashboard").json()


def submit(c, path, body=None, method="POST", code=200):
    revision = view(c)["revision"]
    response = c.request(
        method, "/api/" + path, json=body, headers={"If-Match": str(revision)}
    )
    assert response.status_code == code, response.text
    if code != 204:
        return response.json()


def payment(key="one", account="car", amount=800000, day=1):
    return dict(id=key, account=account, amount=amount, day=f"2026-07-{day:02}")


def test_preview_does_not_commit(client):
    before = view(client)
    proposal = view(client)["inputs"]
    proposal["incomes"][0]["day"] = "2026-07-16"
    preview = submit(client, "plans/preview", proposal)
    assert preview["plan"]["gap"]["remaining"] == -100000
    assert view(client) == before
    submit(client, "plans", proposal)
    assert view(client)["inputs"] == proposal
    assert (
        client.post("/api/plans", headers={"If-Match": "1"}, json=proposal).status_code
        == 409
    )


def test_payment_lifecycle(client):
    submit(client, "payments", payment(), code=201)
    submit(client, "payments", payment(), code=409)
    submit(client, "payments/one", payment(amount=500000), "PUT")
    assert view(client)["plan"]["cash"] == 500000
    submit(client, "payments/one", payment(amount=900000), "PUT", 422)
    assert view(client)["plan"]["cash"] == 500000
    submit(client, "payments/one", method="DELETE")
    assert view(client)["plan"]["cash"] == 1000000


def test_isolation_reset_and_logout(client):
    other = TestClient(main.app, headers={"X-Hisaab": "1"})
    assert other.get("/api/dashboard").status_code == 401
    other.post("/api/demo/start")
    submit(client, "payments", payment(), code=201)
    assert view(other)["plan"]["done"] == 0
    submit(other, "payments/one", method="DELETE", code=404)
    assert view(client)["plan"]["done"] == 1
    submit(client, "demo/reset")
    assert view(client)["plan"]["done"] == 0
    submit(client, "session", method="DELETE", code=204)
    assert client.get("/api/dashboard").status_code == 401


def test_statement(client):
    submit(client, "statements", dict(id="a", balance=3000000), "PUT")
    assert view(client)["plan"]["usage"] == 48
    assert view(client)["plan"]["cash"] == 1000000
    submit(client, "statements/a", method="DELETE")
    assert view(client)["plan"]["usage"] == 50


def test_full_walkthrough(client):
    submit(client, "date", dict(day="2026-07-10"), "PUT")
    assert view(client)["ledger"]["payments"] == []
    assert view(client)["ledger"]["received"] == {}
    submit(client, "payments", payment(day=5), code=201)
    submit(client, "payments", payment("two", "a", 200000, 8), code=201)
    assert view(client)["plan"]["extra"] == 0
    submit(client, "income/confirm", dict(id="pay", day="2026-07-10"))
    assert view(client)["plan"]["extra"] == 900000
    submit(client, "payments", payment("three", "b", 100000, 10), code=201)
    submit(client, "payments", payment("four", "a", 900000, 10), code=201)
    submit(client, "income/pay", method="DELETE", code=422)
    with TestClient(main.app, cookies=client.cookies) as reload:
        state = view(reload)
        assert state["plan"]["done"] == 3 and state["score"] == 684
        assert state["plan"]["usage"] == 38 and state["plan"]["cash"] == 0


def test_validation_and_boundary(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    assert client.get("/api/missing").status_code == 404
    assert (
        client.post(
            "/api/demo/reset", headers={"Sec-Fetch-Site": "cross-site"}
        ).status_code
        == 403
    )
    submit(client, "payments", payment(day=5), code=422)
    submit(client, "plans", dict(opening=-20), code=422)
    submit(client, "income/confirm", dict(id="pay", day="2026-07-10"), code=422)
    assert view(client)["revision"] == 1
