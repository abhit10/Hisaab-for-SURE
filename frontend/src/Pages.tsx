import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  ChevronRight,
  Info,
  Pencil,
  Plus,
  Trash2,
  TrendingDown,
} from "lucide-react";
import {
  byId,
  cards,
  date,
  money,
  obligation,
  pct,
  position,
  useApp,
} from "./data";
import { Heading, Summary, Timeline, Utilisation, Warning } from "./ui";

export function Overview() {
  const { d, open } = useApp();
  const { plan: p, inputs, ledger } = d;
  const pending = inputs.incomes
    .filter((i) => !ledger.received[i.id])
    .sort((a, b) => a.day.localeCompare(b.day));
  const next = pending[0];
  const dues = p.events.filter(
    (e) => !e.income && (!next || e.day <= next.day),
  );
  const highest = cards(d).sort(
    (a, b) => (position(d, b.id).usage || 0) - (position(d, a.id).usage || 0),
  )[0];
  const allocated = p.positions.filter((item) => item.extra);
  const blocked = p.overdue || p.gap;
  const why = blocked
    ? "Resolve the payment warning below before making extra repayments."
    : p.extra
      ? allocated
          .map(
            (item) =>
              "Put " +
              money(item.extra) +
              " towards " +
              byId(d, item.id).name +
              ".",
          )
          .join(" ") + " Required payments are already set aside."
      : dues.length && p.cash === dues.reduce((v, e) => v - e.amount, 0)
        ? "Your " +
          money(p.cash) +
          " covers " +
          dues
            .map((e) => money(-e.amount) + " for " + obligation(byId(d, e.id)))
            .join(" and ") +
          (next ? " before payday." : ".")
        : p.required
          ? "Keep your cash for required payments. Recalculate after confirming any income."
          : "No further card payments fit this plan today.";
  return (
    <>
      <Heading title="Overview" sub="Neha’s repayment plan for July">
        <button
          className="btn dark"
          disabled={!p.positions.some((item) => item.current)}
          onClick={() => open({ mode: "payment" })}
        >
          <Plus size={17} />
          Record payment
        </button>
      </Heading>
      <div className="columns">
        <div className="stack">
          <section className="hero">
            <div className="heroBody">
              <div className="heroTitle">
                Available for extra repayment today
              </div>
              <h2>{money(p.extra)}</h2>
              <p>{why}</p>
              {allocated.length > 0 && (
                <button
                  className="textLink extraAction"
                  onClick={() =>
                    open({ mode: "payment", account: allocated[0].id })
                  }
                >
                  Record {byId(d, allocated[0].id).name} payment{" "}
                  <ArrowRight size={15} />
                </button>
              )}
              <Link to="/planner" className="btn primary">
                View repayment plan <ArrowRight size={17} />
              </Link>
            </div>
            <Summary d={d} />
          </section>
          {blocked && <Warning d={d} />}
          {pending
            .filter((i) => i.day <= ledger.today)
            .map((i) => (
              <div className="strip" key={i.id}>
                <b>
                  {i.name} · {money(i.amount)} pending
                </b>
                <button
                  className="mini"
                  onClick={() => open({ mode: "income", id: i.id })}
                >
                  Confirm receipt
                </button>
              </div>
            ))}
          <Timeline />
        </div>
        <aside className="stack">
          <Link className="promo" to="/payday">
            <span className="icon">
              <CalendarRange size={22} />
            </span>
            <div>
              <h2>Payday Test</h2>
              <p>What if your salary arrives late?</p>
            </div>
            <ArrowRight size={21} />
          </Link>
          <section className="panel credit">
            <div className="row">
              <h2>Credit health</h2>
              <small>Sample report</small>
            </div>
            <div className="score">
              <strong>{d.score}</strong>
              <span>
                Last reported
                <br />
                CIBIL score
              </span>
            </div>
            <div className="note">
              <Info />
              {"One late EMI four months ago. Keep upcoming payments on time."}
            </div>
            {highest && (
              <div className="note">
                <TrendingDown />
                <span>
                  {highest.name} uses {pct(position(d, highest.id).usage)} of
                  its limit.{" "}
                  {position(d, highest.id).current
                    ? "Paying it down lowers utilisation."
                    : "Its balance is clear."}
                </span>
              </div>
            )}
          </section>
          <Utilisation d={d} />
        </aside>
      </div>
    </>
  );
}

export function Accounts() {
  const { d, open, save } = useApp();
  return (
    <>
      <Heading
        title="Accounts"
        sub="Check balances against your latest statements."
      >
        <Link to="/planner?edit=1" className="btn dark">
          <Pencil size={16} /> Edit accounts
        </Link>
      </Heading>
      <div className="columns">
        <div className="stack">
          {!d.inputs.accounts.length && (
            <p>No accounts yet. Add a loan or a card in the planner.</p>
          )}
          {d.inputs.accounts.map((a) => {
            const p = position(d, a.id),
              card = a.kind === "card";
            const check = d.checks.find((c) => c.id === a.id);
            return (
              <section className="panel" key={a.id}>
                <div className="row">
                  <h2>{a.name}</h2>
                  <small className={p.overdue ? "negative" : ""}>
                    {p.required
                      ? (p.overdue ? "Overdue · " : "Due ") + date(a.due)
                      : "Required amount covered"}
                  </small>
                </div>
                <div className="figures">
                  <div>
                    <small>{card ? "Current balance" : "EMI remaining"}</small>
                    <b>{money(p.current)}</b>
                  </div>
                  <div>
                    <small>{card ? "Minimum left" : "Original EMI"}</small>
                    <b>{money(card ? p.required : a.minimum)}</b>
                  </div>
                  {card && (
                    <>
                      <div>
                        <small>Credit limit</small>
                        <b>{money(a.limit)}</b>
                      </div>
                      <div>
                        <small>Annual rate</small>
                        <b>{a.apr / 100}%</b>
                      </div>
                    </>
                  )}
                </div>
                {check && (
                  <p className="fine">
                    Statement on {date(check.day)} · {money(check.balance)}{" "}
                    <button
                      className="textLink"
                      onClick={() =>
                        save("statements/" + a.id, undefined, "DELETE")
                      }
                    >
                      Undo check
                    </button>
                  </p>
                )}
                <div className="flex flex-wrap gap-3 mt-4">
                  {!!p.current && (
                    <button
                      className="mini"
                      onClick={() => open({ mode: "payment", account: a.id })}
                    >
                      Record payment
                    </button>
                  )}
                  {card && (
                    <button
                      className="textLink"
                      onClick={() => open({ mode: "statement", id: a.id })}
                    >
                      Check statement <ChevronRight size={15} />
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
        <aside className="stack">
          <Utilisation d={d} />
          <p className="fine">
            A statement check adjusts estimated balances only. Your issuer and
            credit bureau may report at different times.
          </p>
        </aside>
      </div>
    </>
  );
}

export function HistoryPage() {
  const { d, open, save } = useApp();
  const { plan: p, ledger: l } = d;
  return (
    <>
      <Heading
        title="Payment history"
        sub="Payments you entered, without bank verification."
      >
        <button
          className="btn dark"
          disabled={!p.positions.some((item) => item.current)}
          onClick={() => open({ mode: "payment" })}
        >
          <Plus size={17} /> Record payment
        </button>
      </Heading>
      <div className="panel figures progress">
        {[
          ["Required payments", p.done + " of " + p.count],
          ["Total repaid", money(p.total_paid)],
          ["Paid above minimums", money(p.extra_paid)],
          ["Still required", money(p.required)],
          ["Current utilisation", pct(p.usage)],
          ["Sample CIBIL", d.score],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>{v}</b>
          </div>
        ))}
      </div>
      <div className="columns">
        <section className="panel">
          <h2>Recorded payments</h2>
          {!l.payments.length && (
            <p className="empty">
              No payments yet. Record a full or partial payment to see it here.
            </p>
          )}
          {[...l.payments].reverse().map((r) => (
            <div className="historyRow" key={r.id}>
              <CheckCircle2 size={18} className="text-pine" />
              <div className="grow">
                <b>{byId(d, r.account).name}</b>
                <small>{date(r.day)}</small>
              </div>
              <b>{money(r.amount)}</b>
              <button
                aria-label={"Edit payment on " + byId(d, r.account).name}
                onClick={() => open({ mode: "payment", payment: r })}
              >
                <Pencil size={16} />
              </button>
              <button
                aria-label={"Delete payment on " + byId(d, r.account).name}
                onClick={() =>
                  open({
                    mode: "confirm",
                    title: "Delete payment?",
                    detail:
                      money(r.amount) +
                      " will be added back to available cash.",
                    action: "Delete payment",
                    run: () =>
                      save(
                        "payments/" + r.id,
                        undefined,
                        "DELETE",
                        "Payment removed",
                      ),
                  })
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <h3 className="mt-8">Income contributions</h3>
          {!d.inputs.incomes.length && <p>No scheduled income.</p>}
          {d.inputs.incomes.map((i) => (
            <div className="historyRow" key={i.id}>
              <div className="grow">
                <b>{i.name}</b>
                <small>
                  {l.received[i.id]
                    ? "Received " + date(l.received[i.id])
                    : "Expected " + date(i.day)}
                </small>
              </div>
              <b>{money(i.amount)}</b>
              {l.received[i.id] ? (
                <button
                  className="mini"
                  onClick={() =>
                    save(
                      "income/" + i.id,
                      undefined,
                      "DELETE",
                      "Receipt removed",
                    )
                  }
                >
                  Undo
                </button>
              ) : (
                <button
                  className="mini"
                  onClick={() => open({ mode: "income", id: i.id })}
                >
                  Confirm
                </button>
              )}
            </div>
          ))}
        </section>
        <aside className="stack">
          <div className="panel">
            <h2>Paid against required</h2>
            {d.inputs.accounts.map((a) => {
              const pos = position(d, a.id);
              return (
                <div key={a.id} className="row ledger">
                  <div>
                    <b>{a.name}</b>
                    <small>
                      {pos.paid > a.minimum
                        ? money(pos.paid - a.minimum) + " extra"
                        : pos.required
                          ? money(pos.required) + " left"
                          : "Covered"}
                    </small>
                  </div>
                  <span>
                    {money(pos.paid)} / {money(a.minimum)}
                  </span>
                </div>
              );
            })}
          </div>
          <Link className="textLink" to="/accounts">
            Reconcile statement balances <ArrowRight size={16} />
          </Link>
        </aside>
      </div>
    </>
  );
}
