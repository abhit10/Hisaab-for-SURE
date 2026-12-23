import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, RotateCcw } from "lucide-react";
import {
  Dashboard,
  day,
  numberDay,
  money,
  date,
  Plan,
  request,
  useApp,
  byId,
  obligation,
} from "./data";
import { DateInput, Heading, Warning } from "./ui";

// Step lines preserve the balance between events. Values always come from the API.
function CashChart({
  original,
  scenario,
  start,
}: {
  original: Plan;
  scenario: Plan;
  start: string;
}) {
  const balances = [
    original.cash,
    ...[original, scenario].flatMap((p) => p.events.map((e) => e.remaining)),
  ];
  const min = Math.min(0, ...balances),
    max = Math.max(100, ...balances);
  const x = (n: number) => 12 + ((n - 1) / 30) * 696;
  const y = (val: number) => 20 + ((max - val) / (max - min)) * 159;
  function path(p: Plan) {
    return (
      "M" +
      x(numberDay(start)) +
      " " +
      y(p.cash) +
      p.events
        .map(
          (e) =>
            " H" +
            x(Math.max(numberDay(start), numberDay(e.day))) +
            " V" +
            y(e.remaining),
        )
        .join("") +
      " H708"
    );
  }
  return (
    <div className="chart">
      <div className="row">
        <h2>Repayment cash</h2>
        <small>July · after each event</small>
      </div>
      <div className="legend">
        <span>
          <i />
          Saved
        </span>
        <span>
          <i />
          Test
        </span>
      </div>
      <div className="plot">
        <div className="axis">
          <small>{money(max)}</small>
          <small>{money(min)}</small>
        </div>
        <svg
          viewBox="0 0 720 200"
          preserveAspectRatio="none"
          role="img"
          aria-label="July cash balance, saved versus test. Event values below."
        >
          {[20, 99, 179].map((v) => (
            <path key={v} stroke="#d9e3e0" d={"M12 " + v + " H708"} />
          ))}
          <path
            stroke="#8a9996"
            strokeDasharray="3 4"
            d={"M12 " + y(0) + " H708"}
          />
          <path
            d={path(original)}
            fill="none"
            stroke="#8ca49a"
            strokeWidth="3"
            strokeDasharray="7 5"
          />
          <path
            d={path(scenario)}
            fill="none"
            stroke="#00685e"
            strokeWidth="3.3"
          />
          {scenario.events.map((e) => (
            <circle
              key={e.id}
              cx={x(Math.max(numberDay(start), numberDay(e.day)))}
              cy={y(e.remaining)}
              r={e.remaining < 0 ? 7 : 5}
              stroke="white"
              strokeWidth="2"
              fill={e.remaining < 0 ? "#a63621" : "#00685e"}
            >
              <title>
                {date(e.day)} · {money(e.remaining)}
              </title>
            </circle>
          ))}
        </svg>
        <div className="ticks">
          {[1, 6, 11, 16, 21, 26, 31].map((n) => (
            <small key={n}>{n}</small>
          ))}
        </div>
      </div>
    </div>
  );
}
export function Payday() {
  const { d, open, save, busy } = useApp();
  const available = d.inputs.incomes.filter((i) => !d.ledger.received[i.id]);
  const [target, choose] = useState(available[0]?.id);
  const event = available.find((i) => i.id === target);
  const [selected, change] = useState(event?.day || "");
  const [result, show] = useState<Dashboard>(d);
  const [error, fail] = useState("");
  const [loading, setLoading] = useState(false);
  const original = event?.day;
  const invalid = !selected || selected < d.ledger.today || selected > day(31);
  useEffect(() => {
    fail("");
    if (!target || selected === original) {
      show(d);
      setLoading(false);
      return;
    }
    if (invalid) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      const inputs = {
        ...d.inputs,
        incomes: d.inputs.incomes.map((i) =>
          i.id === target ? { ...i, day: selected } : i,
        ),
      };
      request<Dashboard>(
        "plans/preview",
        "POST",
        inputs,
        d.revision,
        controller.signal,
      )
        .then((v) => {
          if (!controller.signal.aborted) show(v);
        })
        .catch((e) => {
          if (!controller.signal.aborted) fail(e.message);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 80);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [d, original, target, selected, invalid]);
  if (!event)
    return (
      <>
        <Heading
          title="Payday Test"
          sub="There are no pending contributions to move."
        />
        <Link className="btn dark" to="/planner?edit=1">
          Add expected income
        </Link>
      </>
    );
  const p = result.plan;
  const current =
    !invalid &&
    !error &&
    !loading &&
    result.inputs.incomes.find((i) => i.id === target)?.day === selected;
  const blocked = p.gap || p.overdue;
  const apply = () =>
    open({
      mode: "confirm",
      title: "Apply this payday?",
      detail:
        "Change " +
        event.name +
        " from " +
        date(event.day) +
        " to " +
        date(selected) +
        " in the saved plan. This won’t confirm receipt.",
      action: "Apply change",
      run: () => save("plans", result.inputs, "POST", "Payday updated"),
    });
  return (
    <>
      <Heading
        title="Payday Test"
        sub="Move your expected income to see which payments you can cover."
      >
        <button className="btn plain" onClick={() => change(event.day)}>
          <RotateCcw size={16} /> Reset scenario
        </button>
      </Heading>
      <div className="columns test">
        <div className="stack">
          <section className="panel controls">
            {available.length > 1 && (
              <label>
                Income event
                <select
                  value={target}
                  onChange={(e) => {
                    choose(e.target.value);
                    change(available.find((i) => i.id === e.target.value)!.day);
                  }}
                >
                  {available.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="row">
              <div>
                <small>{event.name} contribution</small>
                <h2>{money(event.amount)}</h2>
              </div>
              <DateInput label="Test date" value={selected} onChange={change} />
            </div>
            <label className="slider">
              Move payday <b>{selected ? date(selected) : "Pick a date"}</b>
              <input
                type="range"
                min={numberDay(d.ledger.today)}
                max={31}
                value={selected ? numberDay(selected) : 1}
                onChange={(e) => change(day(+e.target.value))}
                aria-label="Payday slider"
              />
            </label>
            <div className="row">
              <small>{date(d.ledger.today)}</small>
              <small>Saved · {date(event.day)}</small>
              <small>31 July</small>
            </div>
            <div className="flex gap-2 flex-wrap mt-5">
              <button className="mini" onClick={() => change(event.day)}>
                Original · {date(event.day)}
              </button>
              {[3, 6]
                .filter(
                  (n) =>
                    numberDay(event.day) + n <= 31 &&
                    day(numberDay(event.day) + n) >= d.ledger.today,
                )
                .map((n) => (
                  <button
                    key={n}
                    className={
                      "mini " +
                      (numberDay(selected) === numberDay(event.day) + n
                        ? "selected"
                        : "")
                    }
                    onClick={() => change(day(numberDay(event.day) + n))}
                  >
                    +{n} days
                  </button>
                ))}
            </div>
          </section>
          <div className="result" aria-live="polite">
            {invalid ? (
              <p>Choose a July date on or after the demo date.</p>
            ) : error ? (
              <p className="negative">{error}</p>
            ) : !current ? (
              <p>Checking dates…</p>
            ) : blocked ? (
              <Warning d={result} incomeId={target} />
            ) : (
              <div className="alert good">
                <CheckCircle2 />
                <div>
                  <strong>All required payments fit.</strong>
                  <p>
                    {money(p.forecast)} available for extra card payments this
                    cycle if the expected funds arrive.
                  </p>
                </div>
              </div>
            )}
          </div>
          <section className="panel compare">
            <h2>Scenario comparison</h2>
            <div>
              <span>Payday</span>
              <b>{date(event.day)}</b>
              <b>{current ? date(selected) : "—"}</b>
            </div>
            <div>
              <span>Lowest cash</span>
              <b>{money(d.plan.floor)}</b>
              <b className={p.floor < 0 ? "negative" : ""}>
                {current ? money(p.floor) : "—"}
              </b>
            </div>
            <div>
              <span>Extra this cycle</span>
              <b>{money(d.plan.forecast)}</b>
              <b>{current ? money(p.forecast) : "—"}</b>
            </div>
            <button
              className="btn dark w-full"
              onClick={apply}
              disabled={!current || selected === original || busy}
            >
              Apply scenario <ArrowRight size={16} />
            </button>
          </section>
        </div>
        <section className="panel" aria-busy={!current}>
          <CashChart original={d.plan} scenario={p} start={d.ledger.today} />
          <div className="tableWrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Event</th>
                  <th>Change</th>
                  <th>Cash left</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{date(d.ledger.today)}</td>
                  <td>Available</td>
                  <td>—</td>
                  <td>{money(p.cash)}</td>
                </tr>
                {p.events.map((e) => (
                  <tr key={e.id} className={e.remaining < 0 ? "risk" : ""}>
                    <td>{date(e.day)}</td>
                    <td>{e.income ? e.name : obligation(byId(d, e.id))}</td>
                    <td className={e.income ? "text-pine" : ""}>
                      {e.income ? "+" : ""}
                      {money(e.amount)}
                    </td>
                    <td>{money(e.remaining)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="fine">
            Bills come before unconfirmed income on the same day. Negative cash
            shows missing funds, not an overdraft. Extra payments are excluded
            from this timeline.
          </p>
        </section>
      </div>
    </>
  );
}
