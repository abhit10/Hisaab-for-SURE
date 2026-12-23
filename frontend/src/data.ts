import { createContext, useContext } from "react";
import { z } from "zod";

export type Account = {
  id: string;
  name: string;
  kind: "card" | "loan";
  due: string;
  minimum: number;
  balance: number;
  limit: number;
  apr: number;
};
export type Income = { id: string; name: string; amount: number; day: string };
export type Inputs = {
  salary: number;
  essentials: number;
  buffer: number;
  opening: number;
  accounts: Account[];
  incomes: Income[];
};
export type Payment = {
  id: string;
  account: string;
  amount: number;
  day: string;
};
export type Flow = {
  id: string;
  name: string;
  day: string;
  amount: number;
  remaining: number;
  income: boolean;
};
export type Position = {
  id: string;
  paid: number;
  required: number;
  current: number;
  extra: number;
  forecast_extra: number;
  projected: number;
  usage: number | null;
  projected_usage: number | null;
  overdue: boolean;
};
export type Plan = {
  budget: number;
  cash: number;
  required: number;
  pending: number;
  floor: number;
  extra: number;
  forecast: number;
  gap: Flow | null;
  overdue: boolean;
  events: Flow[];
  positions: Position[];
  original_usage: number | null;
  usage: number | null;
  projected_usage: number | null;
  total_paid: number;
  extra_paid: number;
  done: number;
  count: number;
};
export type Dashboard = {
  revision: number;
  inputs: Inputs;
  name: string;
  score: number;
  plan: Plan;
  ledger: {
    today: string;
    payments: Payment[];
    received: Record<string, string>;
    adjustments: Record<string, number>;
  };
  checks: { id: string; day: string; balance: number; delta: number }[];
};

export const day = (n: number) => "2026-07-" + String(n).padStart(2, "0");
export const numberDay = (s: string) => Number(s.slice(-2));
export const date = (s: string) => numberDay(s) + " July";
export const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: n % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(n / 100);
export const pct = (n: number | null) => (n === null ? "—" : n + "%");
export const paise = z
  .string()
  .regex(/^\d{1,11}(\.\d{1,2})?$/)
  .transform((s) => {
    const [whole, fraction = ""] = s.split(".");
    return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  })
  .pipe(z.number().max(1e12));
export const uid = () => crypto.randomUUID();
export const position = (d: Dashboard, id: string) =>
  d.plan.positions.find((p) => p.id === id)!;
export const cards = (d: Dashboard) =>
  d.inputs.accounts.filter((a) => a.kind === "card");
export const byId = (d: Dashboard, id: string) =>
  d.inputs.accounts.find((a) => a.id === id)!;
export const obligation = (a: Account) =>
  a.name + (a.kind === "card" ? " minimum" : " EMI");

export class Failure extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function request<T = Dashboard>(
  path: string,
  method = "GET",
  body?: unknown,
  revision?: number,
  signal?: AbortSignal,
): Promise<T> {
  const res = await fetch("/api/" + path, {
    method,
    signal,
    headers: {
      "Content-Type": "application/json",
      "X-Hisaab": "1",
      ...(revision ? { "If-Match": String(revision) } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const result = await res.json().catch(() => null);
  if (!res.ok)
    throw new Failure(
      result?.detail || "Service unavailable. Please try again.",
      res.status,
    );
  return result;
}
export type Dialog =
  | { mode: "payment"; account?: string; payment?: Payment }
  | { mode: "income"; id: string }
  | { mode: "statement"; id: string }
  | { mode: "date" | "profile" | "reset" | "logout" }
  | {
      mode: "confirm";
      title: string;
      detail: string;
      action: string;
      run: () => void;
    };
interface State {
  d: Dashboard;
  open: (modal: Dialog | null) => void;
  save: (
    path: string,
    body?: unknown,
    method?: string,
    message?: string,
  ) => Promise<boolean>;
  busy: boolean;
}
export const Context = createContext<State | null>(null);
export const useApp = () => useContext(Context)!;
