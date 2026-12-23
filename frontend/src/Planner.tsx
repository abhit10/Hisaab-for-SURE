import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  Account,
  byId,
  cards,
  Dashboard,
  date,
  day,
  Inputs,
  money,
  obligation,
  paise,
  pct,
  position,
  request,
  uid,
  useApp,
} from "./data";
import { Heading, DateInput, Summary, Utilisation, Warning } from "./ui";

type AmountProps = {
  label: string;
  value: number;
  change: (v: number) => void;
  disabled?: boolean;
};
function Amount({ label, value, change, disabled }: AmountProps) {
  const [raw, set] = useState(String(value / 100));
  const invalid = !paise.safeParse(raw).success;
  return (
    <label>
      {label}
      <input
        disabled={disabled}
        required
        type="text"
        inputMode="decimal"
        value={raw}
        pattern="[0-9]{1,11}([.][0-9]{1,2})?"
        aria-invalid={invalid}
        onChange={(e) => {
          const v = e.target.value;
          set(v);
          const n = paise.safeParse(v);
          change(n.success ? n.data : 0);
        }}
      />
      {invalid && (
        <small className="negative">
          Enter a positive value or zero, with up to two decimal places.
        </small>
      )}
    </label>
  );
}
function Editor({
  inputs: i,
  update,
  submit,
  cancel,
  reset,
  error,
  waiting,
}: {
  inputs: Inputs;
  update: (v: Inputs) => void;
  submit: () => void;
  cancel: () => void;
  reset: () => void;
  error: string;
  waiting: boolean;
}) {
  const { d } = useApp();
  const cap = i.salary - i.buffer - i.essentials;
  const budget = i.opening + i.incomes.reduce((s, n) => s + n.amount, 0);
  function add(kind: Account["kind"]) {
    update({
      ...i,
      accounts: [
        ...i.accounts,
        {
          id: uid(),
          kind,
          name: kind === "loan" ? "New loan" : "New card",
          balance: 0,
          limit: 0,
          minimum: 0,
          apr: 0,
          due: day(25),
        },
      ],
    });
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Heading
        title="Edit financial details"
        sub="Use fictional amounts in rupees for this July cycle."
      >
        <button type="button" className="btn plain" onClick={cancel}>
          Cancel
        </button>
      </Heading>
      <fieldset disabled={waiting} className="stack edit">
        <section className="panel">
          <h2>Repayment budget</h2>
          <p>
            Salary less essentials and your buffer sets a ceiling. Opening cash
            and future contributions are the two parts of your plan.
          </p>
          <div className="fields">
            {(
              [
                ["salary", "Take-home salary"],
                ["essentials", "Essentials"],
                ["buffer", "Emergency buffer"],
                ["opening", "Cash available on 1 July"],
              ] as const
            ).map(([k, label]) => (
              <Amount
                key={k}
                label={label}
                value={i[k]}
                change={(v) => update({ ...i, [k]: v })}
              />
            ))}
          </div>
          <div className={"strip " + (cap < budget ? "negative" : "")}>
            <b>Planned {money(budget)}</b>
            <span>Budget ceiling {money(cap)}</span>
            {budget > cap && (
              <b role="alert">
                Reduce expenses, opening cash or contributions by{" "}
                {money(budget - cap)} to fit your income.
              </b>
            )}
          </div>
        </section>
        <section className="panel">
          <div className="row">
            <h2>Expected income</h2>
            <button
              className="mini"
              type="button"
              onClick={() =>
                update({
                  ...i,
                  incomes: [
                    ...i.incomes,
                    {
                      id: uid(),
                      name: "Contribution",
                      day: day(20),
                      amount: 0,
                    },
                  ],
                })
              }
            >
              <Plus size={15} /> Add income
            </button>
          </div>
          {i.incomes.map((inc) => {
            const locked = !!d.ledger.received[inc.id];
            const patch = (values: Partial<typeof inc>) =>
              update({
                ...i,
                incomes: i.incomes.map((a) =>
                  a.id === inc.id ? { ...a, ...values } : a,
                ),
              });
            return (
              <fieldset disabled={locked} key={inc.id} className="fields">
                <label>
                  Income name
                  <input
                    required
                    maxLength={32}
                    value={inc.name}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </label>
                <Amount
                  label="Repayment contribution"
                  value={inc.amount}
                  change={(amount) => patch({ amount })}
                />
                <DateInput
                  label="Expected date"
                  value={inc.day}
                  onChange={(day) => patch({ day })}
                />
                <button
                  type="button"
                  className="textLink"
                  onClick={() =>
                    update({
                      ...i,
                      incomes: i.incomes.filter((n) => n !== inc),
                    })
                  }
                >
                  {locked ? (
                    "Confirmed"
                  ) : (
                    <>
                      <Trash2 size={15} /> Remove income
                    </>
                  )}
                </button>
              </fieldset>
            );
          })}
        </section>
        <section className="panel">
          <div className="row flex-wrap">
            <h2>Accounts</h2>
            <div className="flex gap-2">
              <button
                className="mini"
                type="button"
                onClick={() => add("card")}
              >
                + Add card
              </button>
              <button
                className="mini"
                type="button"
                onClick={() => add("loan")}
              >
                + Add loan
              </button>
            </div>
          </div>
          <p>
            Enter opening statement amounts. Hisaab subtracts recorded payments
            once. Use Accounts to check today’s balance.
          </p>
          {i.accounts.map((a) => {
            const patch = (values: Partial<Account>) =>
              update({
                ...i,
                accounts: i.accounts.map((c) =>
                  c.id === a.id ? { ...a, ...values } : c,
                ),
              });
            const card = a.kind === "card";
            return (
              <div key={a.id} className="fields accountEdit">
                <label>
                  {card ? "Card" : "Loan"} name
                  <input
                    value={a.name}
                    required
                    maxLength={32}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </label>
                {card && (
                  <>
                    <Amount
                      label="Opening balance"
                      value={a.balance}
                      change={(balance) => patch({ balance })}
                    />
                    <Amount
                      label="Credit limit"
                      value={a.limit}
                      change={(limit) => patch({ limit })}
                    />
                    <Amount
                      label="Annual rate (%)"
                      value={a.apr}
                      change={(apr) => patch({ apr })}
                    />
                  </>
                )}
                <Amount
                  label={card ? "Minimum due" : "Monthly EMI"}
                  value={a.minimum}
                  change={(minimum) => patch({ minimum })}
                />
                <DateInput
                  label="Due date"
                  value={a.due}
                  onChange={(due) => patch({ due })}
                />
                <button
                  className="textLink"
                  type="button"
                  onClick={() =>
                    update({
                      ...i,
                      accounts: i.accounts.filter((v) => v !== a),
                    })
                  }
                >
                  <Trash2 size={15} /> Remove account
                </button>
              </div>
            );
          })}
        </section>
      </fieldset>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div className="actions">
        <button className="btn plain" type="button" onClick={reset}>
          <RotateCcw size={16} />
          Reset changes
        </button>
        <button className="btn dark" disabled={waiting || budget > cap}>
          {waiting ? "Checking…" : "Preview plan"} <ArrowRight size={16} />
        </button>
      </div>
    </form>
  );
}
function Allocation({ data: d }: { data: Dashboard }) {
  const blocked = d.plan.gap || d.plan.overdue;
  const ordered = cards(d).sort(
    (a, b) =>
      b.apr - a.apr || a.due.localeCompare(b.due) || a.id.localeCompare(b.id),
  );
  return (
    <section className="panel">
      <h2>Card payment split</h2>
      {!blocked && d.plan.forecast > 0 && (
        <p className="fine">
          Set aside {money(d.plan.required)} for remaining dues.{" "}
          {d.plan.forecast > d.plan.extra
            ? "Make the conditional extra payments only once the expected funds clear."
            : "The extra amounts below are available today."}
        </p>
      )}
      {!ordered.length ? (
        <p>No cards to pay down.</p>
      ) : blocked ? (
        <p>Resolve the warning before relying on a projection.</p>
      ) : (
        <>
          {ordered.map((a) => {
            const p = position(d, a.id);
            return (
              <div key={a.id} className="allocation">
                <div className="row">
                  <b>
                    {a.name} · {a.apr / 100}% APR
                  </b>
                  <b>{money(p.paid + p.required + p.forecast_extra)} total</b>
                </div>
                <small>
                  {money(p.paid)} recorded + {money(p.required)} required +{" "}
                  {money(p.forecast_extra)} extra
                </small>
                <p>
                  {money(a.balance)} opening balance <ArrowRight size={14} />{" "}
                  {money(p.projected)} projected · {pct(p.projected_usage)}
                </p>
              </div>
            );
          })}
          <details>
            <summary>
              Why this recommendation? <ChevronDown size={17} />
            </summary>
            <p>
              Reserve each EMI and minimum once. Extra money goes to the highest
              annual rate first. Equal rates use the earlier due date, then the
              account ID.
            </p>
            <p>
              The total you pay determines combined utilisation. The rate
              decides how we split the money across cards.
            </p>
          </details>
        </>
      )}
      <p className="fine">
        Pay full statements when affordable. Unpaid balances can accrue
        interest.
      </p>
    </section>
  );
}
export function Planner() {
  const { d, save, busy } = useApp();
  const [params, setParams] = useSearchParams();
  const [inputs, update] = useState(d.inputs);
  const [preview, setPreview] = useState<Dashboard | null>(null);
  const [version, refresh] = useState(0);
  const [waiting, wait] = useState(false);
  const [error, fail] = useState("");
  const [compare, toggle] = useState(false);
  const reset = () => {
    refresh(version + 1);
    update(d.inputs);
    setPreview(null);
    fail("");
    toggle(false);
  };
  const edit = (editing: boolean) => {
    setParams(editing ? { edit: "1" } : {}, { replace: true });
    window.scrollTo(0, 0);
  };
  async function check() {
    wait(true);
    fail("");
    try {
      setPreview(await request("plans/preview", "POST", inputs));
      edit(false);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  if (params.has("edit"))
    return (
      <Editor
        key={version}
        inputs={inputs}
        update={update}
        submit={check}
        reset={reset}
        cancel={() => {
          reset();
          edit(false);
        }}
        waiting={waiting}
        error={error}
      />
    );
  const current = preview || d,
    p = current.plan;
  const allocated = p.positions.filter((a) => a.extra);
  const latest = p.events.filter((e) => e.income).at(-1);
  return (
    <>
      <Heading
        title={preview ? "Plan preview" : "Repayment planner"}
        sub={
          preview
            ? "Your saved plan is unchanged."
            : "July 2026 · Required payments first, then higher interest cards."
        }
      >
        <button className="btn plain" onClick={() => edit(true)}>
          <Pencil size={16} /> Edit inputs
        </button>
        {preview ? (
          <button
            disabled={busy}
            className="btn dark"
            onClick={() => save("plans", inputs, "POST", "Plan saved")}
          >
            <Check size={17} /> Save plan
          </button>
        ) : (
          <button className="btn plain" onClick={() => window.print()}>
            <Printer size={16} /> Print plan
          </button>
        )}
      </Heading>
      {preview && (
        <div className="strip mb-4">
          <button className="textLink" onClick={reset}>
            Reset changes
          </button>
          <button className="textLink" onClick={() => toggle(!compare)}>
            Compare scenarios <ChevronDown size={16} />
          </button>
        </div>
      )}
      {preview && compare && (
        <section className="panel mb-4">
          <h2>Saved plan vs preview</h2>
          {[d, current].map((v, n) => (
            <div className="row ledger" key={n}>
              <b>{n ? "Preview" : "Saved"}</b>
              <span>
                {money(v.plan.floor)} lowest · {money(v.plan.extra)} extra today
                · {pct(v.plan.projected_usage)} usage
              </span>
            </div>
          ))}
        </section>
      )}
      <div className="columns">
        <div className="stack">
          <Warning d={current} />
          <section className="hero">
            <div className="heroBody">
              <div className="heroTitle">Extra available today</div>
              <h2>{money(p.extra)}</h2>
              <p>
                {allocated.length
                  ? allocated
                      .map(
                        (a) =>
                          money(a.extra) + " to " + byId(current, a.id).name,
                      )
                      .join(" · ")
                  : "Keep your available cash for required payments."}
              </p>
              {!!latest && p.forecast > p.extra && (
                <p>
                  If all income clears by {date(latest.day)}, the cycle allows{" "}
                  {money(p.forecast)} extra in total.
                </p>
              )}
            </div>
            <Summary d={current} />
          </section>
          <section className="panel">
            <h2>Required cash flow</h2>
            <div className="tableWrap">
              <table>
                <thead>
                  <tr>
                    <th>By</th>
                    <th>Event</th>
                    <th>Amount</th>
                    <th>Cash left</th>
                  </tr>
                </thead>
                <tbody>
                  {p.events.map((e) => (
                    <tr key={e.id} className={e.remaining < 0 ? "risk" : ""}>
                      <td>{date(e.day)}</td>
                      <td>
                        {e.income ? e.name : obligation(byId(current, e.id))}
                        <small>
                          {e.income ? "Confirm before use" : "Pay by due date"}
                        </small>
                      </td>
                      <td>{money(e.amount)}</td>
                      <td>{money(e.remaining)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!p.events.length && <p>No upcoming payments or income.</p>}
            <p className="fine">
              The lowest running balance is {money(p.floor)} before extra
              payments. Today’s extra cannot exceed that amount or the remaining
              card balances.
            </p>
          </section>
          <Allocation data={current} />
        </div>
        <aside className="stack">
          <Utilisation d={current} />
          <div className="panel">
            <h2>Combined utilisation</h2>
            <div className="score">
              <strong>{pct(p.original_usage)}</strong>
              <ArrowRight />
              <strong>
                {p.gap || p.overdue ? "—" : pct(p.projected_usage)}
              </strong>
            </div>
            <small>Opening to projected · July cycle</small>
          </div>
          {!preview && (
            <Link to="/payday" className="promo">
              <h3>Compare scenarios</h3>Payday Test <ArrowRight size={17} />
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}
