import {
  ArrowRight,
  ArrowDownRight,
  CalendarDays,
  Check,
  Clock3,
  CreditCard,
  Landmark,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { Link } from "react-router-dom";
import {
  byId,
  cards,
  Dashboard,
  date,
  day,
  money,
  numberDay,
  obligation,
  pct,
  position,
  useApp,
} from "./data";

export function Wordmark() {
  return (
    <span className="wordmark">
      <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="10" fill="#102329" />
        <path
          d="M11 8v20M25 8v20M11 21l14-6"
          stroke="#D1EF41"
          strokeWidth="4.5"
        />
      </svg>
      Hisaab
    </span>
  );
}

export function DateInput({
  label,
  value,
  onChange,
  max = day(31),
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  max?: string;
}) {
  return (
    <label>
      {label}
      <input
        min={day(1)}
        max={max}
        type="date"
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
export function Heading({
  title,
  sub,
  children,
}: {
  title: string;
  sub: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="heading">
      <div>
        <h1>{title}</h1>
        <p>{sub}</p>
      </div>
      <div className="flex gap-2 flex-wrap">{children}</div>
    </header>
  );
}
export function Warning({ d, incomeId }: { d: Dashboard; incomeId?: string }) {
  const g = d.plan.gap;
  const inc = d.inputs.incomes.find((i) => i.id === incomeId);
  const days = g && inc ? numberDay(inc.day) - numberDay(g.day) : 0;
  if (!g && !d.plan.overdue) return null;
  const late = d.plan.positions
    .filter((p) => p.overdue)
    .map((p) => byId(d, p.id).name)
    .join(", ");
  return (
    <div role="alert" className="alert">
      <TriangleAlert size={21} />
      <div>
        {d.plan.overdue && <strong>Overdue · {late}</strong>}
        {g && (
          <>
            <strong>
              You’re {money(-g.remaining)} short on {date(g.day)}.
            </strong>
            <p>
              {obligation(byId(d, g.id))} of {money(-g.amount)} is due{" "}
              {inc && days > 0
                ? (days === 1 ? "one day" : days + " days") +
                  " before " +
                  inc.name.toLowerCase() +
                  " arrives."
                : inc && days === 0
                  ? "on payday. Unconfirmed income counts after bills."
                  : "on " + date(g.day) + "."}
            </p>
          </>
        )}
        <p>
          Pause extra repayments.{" "}
          {d.plan.overdue
            ? "Check the overdue amount with your lender now."
            : "Contact your lender before the due date to discuss options."}
        </p>
      </div>
    </div>
  );
}
export function Utilisation({ d }: { d: Dashboard }) {
  const hasCards = cards(d).length > 0;
  const blocked = d.plan.overdue || d.plan.gap;
  if (!hasCards)
    return (
      <div className="panel">
        <h2>Card utilisation</h2>
        <p>No cards in this plan.</p>
      </div>
    );
  return (
    <section className="panel usage">
      <div className="row">
        <h2>Card utilisation</h2>
        <CreditCard size={20} />
      </div>
      <div className="legend">
        <span>
          <i />
          Current
        </span>
        <span>
          <i />
          Projected
        </span>
      </div>
      {[null, ...cards(d)].map((a) => {
        const p = a && position(d, a.id);
        const now = p ? p.usage : d.plan.usage,
          after = p ? p.projected_usage : d.plan.projected_usage;
        return (
          <div key={a?.id || "total"} className="usageItem">
            <div className="row">
              <b>{a?.name || "Combined"}</b>
              <span>
                {pct(now)} <ArrowRight size={14} />{" "}
                <b className="text-pine">{blocked ? "—" : pct(after)}</b>
              </span>
            </div>
            <div className="track">
              <div style={{ width: Math.min(100, now || 0) + "%" }} />
              {!blocked && (
                <div style={{ width: Math.min(100, after || 0) + "%" }} />
              )}
            </div>
            <small>
              {money(
                p
                  ? p.current
                  : cards(d).reduce((v, c) => v + position(d, c.id).current, 0),
              )}{" "}
              of{" "}
              {money(a ? a.limit : cards(d).reduce((v, c) => v + c.limit, 0))}
            </small>
          </div>
        );
      })}
      <p className="fine">
        {blocked
          ? "Projection paused until all dues are covered."
          : "Assumes all planned payments, fixed limits and no new spending, interest or fees."}
      </p>
    </section>
  );
}
export function Timeline() {
  const { d, open } = useApp();
  const items = [
    ...d.inputs.accounts.map((a) => ({
      id: a.id,
      day: a.due,
      name: obligation(a),
      amount: a.minimum,
      income: false,
    })),
    ...d.inputs.incomes.map((i) => ({ ...i, income: true })),
  ].sort(
    (a, b) => a.day.localeCompare(b.day) || Number(a.income) - Number(b.income),
  );
  return (
    <section className="panel timeline">
      <div className="row">
        <h2>July timeline</h2>
        <Link to="/history" className="textLink">
          History <ArrowRight size={15} />
        </Link>
      </div>
      {!items.length && <p>Add an account or income in the planner.</p>}
      {items.map((i) => {
        const p = i.income ? null : position(d, i.id);
        const done = p ? !p.required : !!d.ledger.received[i.id];
        const overdue = !done && i.day < d.ledger.today;
        const Icon = done
          ? Check
          : i.income
            ? ArrowDownRight
            : byId(d, i.id).kind === "card"
              ? CreditCard
              : Landmark;
        const action = () =>
          i.income
            ? open({ mode: "income", id: i.id })
            : open({ mode: "payment", account: i.id });
        return (
          <div key={i.id} className="timeRow">
            <div className="dateTile">
              {numberDay(i.day)} <span>Jul</span>
            </div>
            <span className={"icon " + (i.income || done ? "green" : "")}>
              <Icon size={18} />
            </span>
            <div className="grow">
              <b>{i.name}</b>
              <small className={overdue ? "negative" : ""}>
                {done
                  ? i.income
                    ? "Received"
                    : "Covered"
                  : overdue
                    ? i.income
                      ? "Unconfirmed"
                      : "Overdue"
                    : i.income
                      ? "Expected"
                      : p?.paid
                        ? "Part paid"
                        : "Upcoming"}
              </small>
            </div>
            <b className={i.income ? "text-pine" : ""}>
              {i.income ? "+" : ""}
              {money(p && !done ? p.required : i.amount)}
            </b>
            {done ? (
              <span className="done">
                <Check size={16} /> Done
              </span>
            ) : (
              <button
                className="mini"
                aria-label={(i.income ? "Confirm " : "Record ") + i.name}
                onClick={action}
              >
                {i.income ? "Confirm" : "Record"}
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
export function Summary({ d }: { d: Dashboard }) {
  return (
    <div className="summary">
      {[
        [Wallet, "Cash available", d.plan.cash],
        [Clock3, "Required payments", d.plan.required],
        [CalendarDays, "Expected income", d.plan.pending],
      ].map(([Icon, label, n]) => {
        const I = Icon as typeof Wallet;
        return (
          <div key={String(label)}>
            <small>
              <I size={15} />
              {String(label)}
            </small>
            <strong>{money(Number(n))}</strong>
          </div>
        );
      })}
    </div>
  );
}
