# Hisaab

**[Open the live demo](https://hisaab-credit-planner.onrender.com/)** · **[View Presentation (PDF)](docs/Hisaab.pdf)**

No sign-up required. If the free Render instance is asleep, allow about a minute for it to start.

**Abhit Kunkalkar** · Product Engineer Intern / Full Stack Developer Intern · Sure Financials

> Create a solution that helps users improve their credit score.

Hisaab helps someone decide how much extra to pay on a credit card **today** while keeping upcoming bills covered. The Payday Test shows which bill becomes unaffordable if income arrives late.

![The Payday Test shows a ₹1,000 gap on 15 July when the salary moves to 16 July](docs/screenshots/payday.png)

[Overview](docs/screenshots/overview.png) · [Repayment planner](docs/screenshots/planner.png) · [Completed history](docs/screenshots/history.png) · [Mobile view](docs/screenshots/mobile.png)

## Try this in 60 seconds

1. Select **Explore Demo**. Neha has ₹10,000 on 1 July. An ₹8,000 EMI and a ₹2,000 minimum use all of it before payday, leaving **₹0 extra**.
2. Open **Payday Test** and choose **+6 days**. Payday moves from 10 to 16 July. Card B falls short by **₹1,000 on 15 July**. Select **Reset scenario** to return to 10 July.
3. In **Overview**, use the date at the top to move to 5 July. Record the car EMI from the timeline. On 8 July record Card A’s minimum. Keep both suggested amounts.
4. Set 10 July and confirm the salary receipt. After reserving ₹1,000 for Card B, Hisaab recommends **₹9,000 extra on Card A**.
5. Open **Repayment Planner** to compare opening and projected utilisation, **50% → 38%**. To finish, record Card B’s minimum in Overview and the ₹9,000 Card A payment in Accounts. Refresh Payment History to see all three obligations covered.

Use **N → Reset demo data** to start again. The date control never marks a payment as made.

## How the plan works

Edit income, essentials, the emergency buffer, cards, loan instalments and income dates. Preview changes before saving. Record partial payments, correct entries in History or check a statement balance in Accounts.

The [Python engine](backend/app/engine.py) replays confirmed transactions in integer paise, then sorts unpaid bills and expected contributions by date. Bills come first on a shared date. The lowest running balance, including cash now, caps the extra payment today. An overdue bill or cash gap pauses extras. The conditional month-end projection assumes expected income clears.

Remaining money goes to cards in descending APR order. Ties use the earlier due date and then the account ID. Each allocation stops at the outstanding balance after its required payment.

Neha takes home ₹60,000. After ₹35,000 of essentials and a ₹5,000 buffer, the ₹20,000 budget consists of ₹10,000 now and ₹10,000 from payday. The ₹8,000 EMI leaves ₹12,000 for the cards.

| Card | Limit | Opening | Minimum + extra | Projected | Utilisation |
| --- | ---: | ---: | ---: | ---: | ---: |
| A · 42% APR | ₹40,000 | ₹32,000 | ₹2,000 + ₹9,000 | ₹21,000 | 80% → 52.5% |
| B · 30% APR | ₹60,000 | ₹18,000 | ₹1,000 + ₹0 | ₹17,000 | 30% → 28.3% |
| Combined | ₹1,00,000 | ₹50,000 | ₹12,000 | ₹38,000 | 50% → 38% |

APR determines the split. The total repaid determines combined utilisation when limits stay fixed. The fictional reported score stays **684**.

## Architecture

```mermaid
flowchart TD
    A[React and TypeScript] -->|Same-origin REST| B[FastAPI and Pydantic]
    B -->|Validated inputs and ledger| C[Python repayment engine]
    B -->|SQLAlchemy transactions| D[(SQLite sessions and activity)]
    C -->|Plan and explanations| B
```

Vite builds the React Router frontend with Tailwind CSS, Lucide, Zod and an SVG cash-flow chart. FastAPI serves the built pages and API. The server scopes each plan to a browser cookie and checks its revision before saving. Preview uses the same engine without writing.

## Run locally

Use Python 3.13 and Node.js 22 with npm. From the project root in Windows PowerShell, run

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\start.ps1
```

Open [127.0.0.1:8000](http://127.0.0.1:8000). First run installs dependencies and builds the UI. Append `-Rebuild` after changing dependencies or source. Use `-Port 8010` if port 8000 is busy. Stop with Ctrl+C.

On Linux or macOS with Python 3.13 active, run

```bash
python -m venv .venv
source .venv/bin/activate
bash scripts/build.sh
bash scripts/start.sh
```

## Verify

From PowerShell after setup, run

```powershell
Push-Location backend
..\.venv313\Scripts\python.exe -m pytest -q
Pop-Location
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```

The build includes TypeScript checks. For optional browser testing, install Playwright locally in the test folder and leave port 8719 free.

```powershell
npm.cmd install --prefix frontend/e2e --no-save --package-lock=false playwright@1
.\frontend\e2e\node_modules\.bin\playwright.cmd install chromium
$env:PYTHON = (Resolve-Path .\.venv313\Scripts\python.exe).Path
node frontend/e2e/demo.cjs
```

The harness launches its own API and temporary SQLite database. It exercises 1440 × 900, 1366 × 768 and 390 × 844. Set `CHROME_PATH` to use an installed Chromium executable instead.

## Demo boundaries

- Use fictional details only. No bank connection, money transfer, bureau access or score prediction. Users confirm transactions themselves.
- One simulated month, July 2026. Projections assume unchanged limits and no new spending, fees or interest. Pay statements in full when affordable. Carried balances can incur interest and bureau updates may differ.
- [Render Blueprint](render.yaml) runs a single service with a health check at `/api/health`. HTTPS is required for production cookies. Sessions expire after 24 hours and can disappear earlier when temporary storage resets. A new demo recreates Neha’s data from [the seed](backend/app/demo.py).
- Next steps include multi-cycle interest modelling, testing recommendations with borrowers and durable PostgreSQL storage before any real-data pilot.
