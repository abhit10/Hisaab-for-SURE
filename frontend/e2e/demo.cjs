// Run after building. The harness starts a disposable database and a real server.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const base = "http://127.0.0.1:8719";
const repo = path.resolve(__dirname, "../..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hisaab-"));
const output = process.env.SCREENSHOTS || tmp;
const server = spawn(
  process.env.PYTHON || "python",
  [
    "-m",
    "uvicorn",
    "app.main:app",
    "--host",
    "127.0.0.1",
    "--port",
    "8719",
    "--log-level",
    "warning",
  ],
  {
    cwd: path.join(repo, "backend"),
    env: {
      ...process.env,
      HISAAB_DB: path.join(tmp, "e2e.sqlite"),
      APP_ENV: "test",
    },
    stdio: "inherit",
  },
);
async function scenario(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const go = (tab) => page.locator('nav a[href="/' + tab + '"]').click();
  const text = async (value) =>
    page.getByText(value, { exact: true }).first().waitFor();
  async function capture(name) {
    await page.mouse.move(1, 1);
    await page.waitForLoadState("networkidle");
    await page.locator(".toast").waitFor({ state: "hidden" });
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
      name + " overflow",
    );
    if (process.env.SCREENSHOTS)
      await page.screenshot({
        path: path.join(output, name + "-" + width + ".png"),
        fullPage: width > 720,
      });
  }
  async function setDate(n) {
    await page.locator(".dateButton").click();
    await button(n + " Jul").click();
    await button("Set demo date").click();
    await page.locator("dialog").waitFor({ state: "hidden" });
  }
  async function pay(label) {
    await button("Record " + label).click();
    await button("Save payment").click();
    await page.locator("dialog").waitFor({ state: "hidden" });
  }
  try {
    await page.goto(base);
    await button("Explore Demo").waitFor();
    await capture("welcome");
    await button("Explore Demo").click();
    await text("₹0");
    await capture("overview");
    await go("payday");
    await button("+6 days").click();
    await text("You’re ₹1,000 short on 15 July.");
    await capture("payday");
    await button("Reset scenario").click();
    await text("All required payments fit.");
    await page.getByLabel("Payday slider").press("ArrowRight");
    await page.getByLabel("Payday slider").press("End");
    await text("You’re ₹1,000 short on 15 July.");
    await button("Reset scenario").click();
    await text("All required payments fit.");
    await go("planner");
    await capture("planner");
    await button("Edit inputs").click();
    await page.getByLabel("Expected date").fill("2026-07-16");
    await capture("edit");
    await button("Preview plan").click();
    await text("You’re ₹1,000 short on 15 July.");
    await page.reload();
    await text("Repayment planner");
    assert.equal(await page.getByRole("alert").count(), 0);
    await go("accounts");
    await capture("accounts");
    await go("overview");
    await setDate(5);
    await pay("Car loan EMI");
    await setDate(8);
    await pay("Card A minimum");
    await setDate(10);
    await button("Confirm Salary").click();
    await page.locator("dialog .primary").click();
    await page.locator(".hero h2").filter({ hasText: "₹9,000" }).waitFor();
    await capture("received");
    await go("planner");
    await text("₹11,000 total");
    await text("₹1,000 total");
    await go("overview");
    await pay("Card B minimum");
    await go("accounts");
    await button("Record payment").first().click();
    await button("Save payment").click();
    await page.locator("dialog").waitFor({ state: "hidden" });
    await go("history");
    await page.reload();
    for (const t of ["3 of 3", "₹20,000", "₹9,000", "38%", "684"])
      await text(t);
    await capture("history");
    await button("Profile menu").click();
    await button("Reset demo data").click();
    await button("Reset demo").click();
    await text("₹0");
    await go("accounts");
    await button("Record payment").first().click();
    await page.getByLabel("Amount (₹)").fill("1500");
    await button("Save payment").click();
    await page.locator("dialog").waitFor({ state: "hidden" });
    await text("₹6,500");
    await go("history");
    await button("Edit payment on Car loan").click();
    await page.getByLabel("Amount (₹)").fill("2000");
    await button("Save changes").click();
    await page.locator("dialog").waitFor({ state: "hidden" });
    await text("₹6,000 left");
    await button("Delete payment on Car loan").click();
    await button("Delete payment").click();
    await page.locator("dialog").waitFor({ state: "hidden" });
    await go("accounts");
    await button("Check statement").first().click();
    await page.getByLabel("Statement balance").fill("30000");
    await button("Update balance").click();
    await page.locator("dialog").waitFor({ state: "hidden" });
    await text("₹30,000");
    await button("Undo check").click();
    await text("₹32,000");
    await go("planner");
    await button("Edit inputs").click();
    await button("+ Add loan").click();
    await page.getByLabel("Monthly EMI").last().fill("500");
    await button("Preview plan").click();
    await page
      .locator("td")
      .filter({ hasText: "New loan EMI" })
      .first()
      .waitFor();
    await button("Save plan").click();
    await page.locator(".toast").waitFor();
    await page.reload();
    await page
      .locator("td")
      .filter({ hasText: "New loan EMI" })
      .first()
      .waitFor();
    await go("payday");
    await button("+6 days").click();
    await button("Apply scenario").click();
    await button("Apply change").click();
    await page.locator("dialog").waitFor({ state: "hidden" });
    await page.reload();
    await text("You’re ₹1,000 short on 15 July.");
    await button("Profile menu").click();
    await button("Sign out").click();
    await page.locator("dialog .primary").click();
    await button("Explore Demo").waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS", width, height);
  } catch (e) {
    console.error(
      "Failed",
      width,
      errors,
      await page
        .locator("body")
        .innerText()
        .catch(() => ""),
    );
    await page.screenshot({
      path: path.join(output, "failed-" + width + ".png"),
    });
    throw e;
  } finally {
    await page.close();
  }
}
async function run() {
  for (let tries = 0; tries < 80; tries++) {
    if (server.exitCode !== null) throw Error("Test server exited");
    if (
      await fetch(base + "/api/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    headless: true,
  });
  try {
    await Promise.all(
      [
        [1440, 900],
        [1366, 768],
        [390, 844],
      ].map(([w, h]) => scenario(browser, w, h)),
    );
  } finally {
    await browser.close();
  }
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => server.kill());
