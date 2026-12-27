// The browser test (B384): an owner logs in on the web and creates a job, against the built API
// and web, on the local stack of local-stack.mjs.
// Runs on promotion PRs (.github/workflows/browser-test.yml) and by hand: `pnpm e2e:web`.
// Spec: agent-os/specs/2026-12-22-1800-promotion-browser-test.
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import {
  makeAccount,
  makeBusiness,
  newPassword,
  outDir,
  say,
  apiUrl as web,
  withLocalStack,
} from "./local-stack.mjs";

const root = resolve(import.meta.dirname, "../..");
// Borrowed from packages/ui, like scripts/perf: one pinned Playwright in the repo.
const { chromium } = createRequire(join(root, "packages/ui/package.json"))("@playwright/test");

const owner = { email: "owner@example.com", password: newPassword(), name: "Test Owner" };
const customer = {
  // On no other part of the page, so finding it means the job is really in the list.
  name: `Customer ${randomBytes(3).toString("hex")}`,
  phone: "(202) 555-0143",
  address: "1 Test Street, New York",
};

async function logInAndCreateJob(page) {
  await page.goto(web);
  await page.getByLabel("Email or username").fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(owner.password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  const newJob = page.getByRole("button", { name: "New job" }).first();
  await newJob.waitFor();
  say("ok log in");

  await newJob.click();
  const drawer = page.getByRole("dialog");
  await drawer.getByLabel("Name", { exact: true }).fill(customer.name);
  await drawer.getByLabel("Phone", { exact: true }).fill(customer.phone);
  await drawer.getByLabel("Address", { exact: true }).fill(customer.address);
  await drawer.getByRole("radiogroup", { name: "Job type" }).getByRole("radio").first().click();
  await drawer.getByRole("radio", { name: "Decide later" }).click();
  await drawer.getByRole("button", { name: "Create job" }).click();
  await drawer.waitFor({ state: "hidden" });
  say("ok create a job");

  // A fresh load, so the job must come from the API and the log in must have lasted.
  await page.goto(`${web}/jobs`);
  await page.getByRole("main").getByText(customer.name, { exact: true }).first().waitFor();
  say("ok the job is in the list after a reload");
}

async function browserTest({ sql, auth, onStop }) {
  await makeAccount(sql, owner);
  await makeBusiness(owner, { name: "Browser Test Shop" });

  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH;
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  onStop(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(20_000);
  // The API's own PUBLIC_API_URL must be https, which this local stack is not.
  await page.route("**/config.json", async (route) => {
    const answer = await route.fetch();
    await route.fulfill({ json: { ...(await answer.json()), EXPO_PUBLIC_API_URL: web } });
  });
  const problems = [];
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  try {
    await logInAndCreateJob(page);
    if (problems.length > 0) throw new Error("the page threw an error");
  } catch (error) {
    await page.screenshot({ path: join(outDir, "failed.png") }).catch(() => undefined);
    for (const line of [...problems, ...auth.unknownCalls]) say(line);
    throw error;
  }
}

withLocalStack({ env: { WEB_DIR: join(root, "apps/web/dist") } }, browserTest).catch((error) => {
  console.error(`fail browser test: ${error.message}`);
  process.exit(1);
});
