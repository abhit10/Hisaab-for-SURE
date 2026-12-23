import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { X, LogOut, RotateCcw, PencilLine } from "lucide-react";
import {
  byId,
  date,
  day,
  Dialog,
  money,
  paise,
  position,
  uid,
  useApp,
} from "./data";
import { DateInput } from "./ui";

export function Modal({
  modal: m,
  children,
}: {
  modal: Dialog;
  children: React.ReactNode;
}) {
  const { d, open, save, busy } = useApp();
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const payment = m.mode === "payment" ? m.payment : undefined;
  const [account, choose] = useState(
    m.mode === "payment"
      ? payment?.account ||
          m.account ||
          d.plan.events.find((e) => !e.income)?.id ||
          d.plan.positions.find((p) => p.extra)?.id ||
          d.plan.positions.find((p) => p.current)?.id ||
          d.inputs.accounts[0]?.id
      : "",
  );
  const [when, setWhen] = useState(payment?.day || d.ledger.today);
  const [id] = useState(uid);
  const [amount, setAmount] = useState<string | null>(
    payment ? String(payment.amount / 100) : null,
  );
  const [err, setErr] = useState("");
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const close = () => {
    if (!busy) open(null);
  };
  const p = account ? position(d, account) : null;
  const suggested = p ? p.required || p.extra : 0;
  const inc =
    m.mode === "income"
      ? d.inputs.incomes.find((i) => i.id === m.id)
      : undefined;
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (m.mode === "date")
      return void save("date", { day: when }, "PUT", "Demo date changed");
    if (m.mode === "income")
      return void save(
        "income/confirm",
        { id: m.id, day: when },
        "POST",
        "Receipt confirmed",
      );
    const n = paise.safeParse(
      amount === null && p && !payment ? String(suggested / 100) : amount,
    );
    if (!n.success || (!n.data && m.mode === "payment"))
      return setErr("Enter a valid amount with up to two decimal places.");
    if (m.mode === "statement")
      void save(
        "statements",
        { id: m.id, balance: n.data },
        "PUT",
        "Balance reconciled",
      );
    if (m.mode === "payment")
      void save(
        payment ? "payments/" + payment.id : "payments",
        { id: payment?.id || id, account, amount: n.data, day: when },
        payment ? "PUT" : "POST",
        "Payment recorded",
      );
  };
  const form = ["date", "income", "payment", "statement"].includes(m.mode);
  const titles = {
    profile: "Neha",
    reset: "Reset July demo?",
    logout: "End this demo?",
    date: "Change demo date",
    income: "Confirm income",
    statement: "Check statement balance",
    payment: payment ? "Edit payment" : "Record payment",
  };
  const button = {
    date: "Set demo date",
    income: "Confirm receipt",
    statement: "Update balance",
    payment: payment ? "Save changes" : "Save payment",
  };
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) close();
      }}
    >
      <div className="modal">
        <div className="row">
          <h2>{m.mode === "confirm" ? m.title : titles[m.mode]}</h2>
          <button aria-label="Close" onClick={close}>
            <X size={22} />
          </button>
        </div>
        {m.mode === "profile" && (
          <>
            <p>
              Fictional profile · Take-home pay {money(d.inputs.salary)}
              <br />
              July repayment budget {money(d.plan.budget)}
            </p>
            <button
              onClick={() => {
                open(null);
                navigate("/planner?edit=1");
              }}
            >
              <PencilLine />
              Edit financial details
            </button>
            <button onClick={() => open({ mode: "reset" })}>
              <RotateCcw />
              Reset demo data
            </button>
            <button onClick={() => open({ mode: "logout" })}>
              <LogOut />
              Sign out
            </button>
          </>
        )}
        {m.mode === "confirm" && (
          <>
            <p>{m.detail}</p>
            <button className="btn primary" disabled={busy} onClick={m.run}>
              {m.action}
            </button>
          </>
        )}
        {(m.mode === "reset" || m.mode === "logout") && (
          <>
            <p>
              This removes your saved changes and payment history in this demo
              session.
            </p>
            <button
              disabled={busy}
              className="btn primary"
              onClick={() =>
                m.mode === "reset"
                  ? save("demo/reset", undefined, "POST", "Demo reset")
                  : save("session", undefined, "DELETE", "")
              }
            >
              {m.mode === "reset" ? "Reset demo" : "Sign out"}
            </button>
          </>
        )}
        {form && (
          <form onSubmit={submit}>
            {m.mode === "date" && (
              <>
                <p>
                  Changing the date won't record payments or confirm income.
                  Undo later activity before moving back.
                </p>
                <div className="days">
                  {[1, 5, 8, 10, 15, 16].map((n) => (
                    <button
                      className={when === day(n) ? "selected" : ""}
                      key={n}
                      type="button"
                      onClick={() => setWhen(day(n))}
                    >
                      {n} Jul
                    </button>
                  ))}
                </div>
              </>
            )}
            {m.mode === "income" && (
              <p>
                Did you receive {money(inc!.amount)} from {inc!.name}? Only
                confirm funds available for repayments.
              </p>
            )}
            {m.mode === "payment" && (
              <>
                <p>
                  Record a payment already made through your bank. Available
                  cash is {money(d.plan.cash)}.
                </p>
                <label>
                  Account
                  <select
                    value={account}
                    onChange={(e) => {
                      choose(e.target.value);
                      setAmount(null);
                    }}
                  >
                    {d.inputs.accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                {p && (
                  <small>
                    {money(p.required)} still required · {money(p.current)}{" "}
                    remaining
                  </small>
                )}
              </>
            )}
            {m.mode === "statement" && (
              <p>
                {byId(d, m.id).name} · Estimate{" "}
                {money(position(d, m.id).current)}. This updates the balance
                without recording a payment. Recheck after correcting old
                payments.
              </p>
            )}
            {(m.mode === "payment" || m.mode === "statement") && (
              <label>
                {m.mode === "statement" ? "Statement balance" : "Amount"} (₹)
                <input
                  required
                  inputMode="decimal"
                  value={
                    amount === null && p && !payment && suggested
                      ? String(suggested / 100)
                      : (amount ?? "")
                  }
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
            )}
            {m.mode !== "statement" && (
              <DateInput
                label={
                  m.mode === "date"
                    ? "Simulation date"
                    : m.mode === "payment"
                      ? "Payment date"
                      : "Date received"
                }
                value={when}
                onChange={setWhen}
                max={m.mode === "date" ? day(31) : d.ledger.today}
              />
            )}
            {m.mode === "income" && when < inc!.day && (
              <small>
                Confirming earlier than the expected date of {date(inc!.day)}.
              </small>
            )}
            {err && (
              <p role="alert" className="negative">
                {err}
              </p>
            )}
            <button className="btn primary" disabled={busy}>
              {button[m.mode as keyof typeof button]}
            </button>
          </form>
        )}
        {children}
      </div>
    </dialog>
  );
}
