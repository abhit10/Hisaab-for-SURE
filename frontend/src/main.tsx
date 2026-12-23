import { useRef, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CreditCard,
  History,
  LayoutDashboard,
  NotebookTabs,
  ShieldCheck,
  X,
} from "lucide-react";
import { Context, Dashboard, date, Dialog, Failure, request } from "./data";
import { Wordmark } from "./ui";
import { Modal } from "./Modal";
import { Accounts, HistoryPage, Overview } from "./Pages";
import { Planner } from "./Planner";
import { Payday } from "./Payday";
import "./style.css";

const tabs = [
  ["overview", "Overview", LayoutDashboard],
  ["planner", "Repayment Planner", NotebookTabs],
  ["payday", "Payday Test", ChartNoAxesCombined],
  ["accounts", "Accounts", CreditCard],
  ["history", "Payment History", History],
] as const;

function App() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [modal, open] = useState<Dialog | null>(null);
  const [error, fail] = useState("");
  const [notice, notify] = useState("");
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const lock = useRef(false);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  useEffect(() => {
    request<Dashboard | null>("session")
      .then(setData)
      .catch((e) => {
        if (e.status !== 401)
          fail("Cannot reach Hisaab. Check the server and try again.");
      })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    const timeout = setTimeout(() => notify(""), 3300);
    return () => clearTimeout(timeout);
  }, [notice]);
  async function save(
    path: string,
    body?: unknown,
    method = "POST",
    message = "Changes saved",
  ) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    fail("");
    notify("");
    try {
      const next = await request<Dashboard | undefined>(
        path,
        method,
        body,
        data?.revision,
      );
      setData(next || null);
      open(null);
      notify(message);
      if (["demo/start", "demo/reset", "session"].includes(path))
        navigate(next ? "/overview" : "/");
      return true;
    } catch (e) {
      if (e instanceof Failure && e.status === 401) {
        setData(null);
        open(null);
      }
      fail(e instanceof Error ? e.message : "Unable to save. Please retry.");
      return false;
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  if (loading)
    return (
      <main className="loading">
        <Wordmark />
        <p>Opening your plan.</p>
      </main>
    );
  const alert = error && (
    <div role="alert" className="error">
      {error}
      <button aria-label="Dismiss error" onClick={() => fail("")}>
        <X size={17} />
      </button>
    </div>
  );
  if (!data)
    return (
      <main className="welcome">
        <div className="intro">
          <Wordmark />
          <div>
            <span className="eyebrow">Credit repayment planner</span>
            <h1>
              How much can you pay <em>today?</em>
            </h1>
            <p>
              Plan card payments around payday without leaving your next EMI
              short. Try it with Neha's July budget.
            </p>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => save("demo/start", undefined, "POST", "")}
            >
              {busy ? "Opening..." : "Explore Demo"} <ArrowRight size={20} />
            </button>
            {alert}
            <small>No sign-up required. All figures are fictional.</small>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <ShieldCheck size={17} /> Private demo session · No bank connection
          </div>
        </div>
        <div
          className="photo"
          role="img"
          aria-label="Two payment cards beside a calendar showing the fifth"
        />
      </main>
    );
  return (
    <Context.Provider
      value={{
        d: data,
        open: (m) => {
          fail("");
          open(m);
        },
        save,
        busy,
      }}
    >
      <div className="top">
        <div className="shell">
          <NavLink to="/overview" aria-label="Hisaab home">
            <Wordmark />
          </NavLink>
          <nav>
            {tabs.map(([path, label, I]) => (
              <NavLink key={path} to={"/" + path}>
                <I size={17} />
                <span>{label}</span>
                <small>
                  {label.replace("Repayment ", "").replace("Payment ", "")}
                </small>
              </NavLink>
            ))}
          </nav>
          <div className="tools">
            <button
              className="dateButton"
              onClick={() => open({ mode: "date" })}
            >
              <CalendarDays size={17} />
              <span>Demo date</span>
              <b>{date(data.ledger.today)}</b>
              <ChevronDown size={15} />
            </button>
            <button
              className="avatar"
              aria-label="Profile menu"
              onClick={() => open({ mode: "profile" })}
            >
              N
            </button>
          </div>
        </div>
      </div>
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
      {!modal && alert && <div className="shell">{alert}</div>}
      <main className="shell content">
        <Routes>
          <Route path="/overview" element={<Overview />} />
          <Route path="/planner" element={<Planner key={data.revision} />} />
          <Route path="/payday" element={<Payday key={data.revision} />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Routes>
        <footer>
          <ShieldCheck size={15} /> Fictional July 2026 demo. Hisaab does not
          move money or access live credit reports.
        </footer>
      </main>
      {modal && <Modal modal={modal}>{alert}</Modal>}
    </Context.Provider>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
