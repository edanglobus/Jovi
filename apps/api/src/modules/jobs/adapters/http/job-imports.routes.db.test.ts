// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B855): the import routes on a real Postgres,
// with real files. What each value and column becomes is in domain/import-picture.test.ts; what the
// database does with it is in supabase/tests/import_jobs.sql. All names and numbers are made up.
import { randomUUID } from "node:crypto";
import {
  type ApiError,
  type HistoryMonth,
  type ImportPicture,
  type JobDetail,
  type JobImport,
  MAX_BODY_BYTES,
} from "@jovi/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSpreadsheetWriter } from "../../../../integrations/spreadsheet";
import { startTestDb, type TestDb } from "../../../../platform/testing";

interface Person {
  userId: string;
  bearer: string;
}

let db: TestDb;
let app: ReturnType<TestDb["app"]>;

beforeAll(async () => {
  db = await startTestDb();
  app = db.app();
}, 120_000);

afterAll(async () => {
  await db?.stop();
});

let phoneCount = 0;
const nextPhone = () => `+1512559${String(1000 + phoneCount++).padStart(4, "0")}`;

const post = (who: Person | null, path: string, body: unknown) =>
  app.request(path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(who && { authorization: `Bearer ${who.bearer}` }),
    },
    body: JSON.stringify(body),
  });
const get = async <T>(who: Person, path: string): Promise<T> => {
  const response = await app.request(path, { headers: { authorization: `Bearer ${who.bearer}` } });
  expect(response.ok, await response.clone().text()).toBe(true);
  return (await response.json()) as T;
};
async function done<T = unknown>(who: Person, path: string, body: unknown): Promise<T> {
  const response = await post(who, path, body);
  expect(response.ok, await response.clone().text()).toBe(true);
  return (await response.json()) as T;
}
const errorOf = async (response: Response) => {
  const { error } = (await response.json()) as ApiError;
  return { status: response.status, code: error.code, why: error.details?.[0]?.message };
};

async function person(): Promise<Person> {
  const userId = await db.signUp(nextPhone());
  return { userId, bearer: (await db.tokenFor(userId)).bearer };
}
async function business() {
  const who = await person();
  const businessId = randomUUID();
  await done(who, "/v1/businesses", {
    id: businessId,
    name: "Bright Home Services",
    timeZone: "America/Chicago",
    tradePack: "locksmith",
  });
  return { businessId, owner: { ...who, bearer: (await db.tokenFor(who.userId)).bearer } };
}

const CSV = [
  "Date,Customer,Phone,Address,Job,Price,Parts,Technician payment,Net income",
  '3/14/2025,Nina North,(555) 222-0101,"88 Elm St, Austin",Rekey,$240.00,40,70,130',
  "3/20/2025,Omar Oak,555-222-0102,7 Cedar Ct,Mailbox lock,$100,,30,70",
  "4/2/2025,No Phone Ned,,,Rekey,$50,,,",
  "4/3/2025,Paula Pine,555-222-0103,1 Oak Rd,Rekey,$100,10,30,99",
  "Total,,,,,$490,40,100,200",
].join("\n");
const file = (text: string, name = "Old jobs.csv") => ({
  name,
  base64: Buffer.from(text).toString("base64"),
});

type Shop = Awaited<ReturnType<typeof business>>;
const check = (shop: Shop, f = file(CSV), choices = {}) =>
  done<{ picture: ImportPicture }>(shop.owner, "/v1/job-imports/check", {
    businessId: shop.businessId,
    file: f,
    choices,
  });
const importBody = (shop: Shop, more: object = {}) => ({
  id: randomUUID(),
  businessId: shop.businessId,
  file: file(CSV),
  seen: { jobs: 3, chargedCents: 39_000 },
  ...more,
});

describe("importing past jobs", () => {
  it("Given a file, when it is checked, then the answer says what comes in, what stays out and why, and nothing is saved", async () => {
    const shop = await business();
    const { picture } = await check(shop);

    expect(picture.problem).toBeNull();
    expect(picture.check).toMatchObject({
      jobs: 3,
      chargedCents: 39_000,
      keptCents: 20_000,
      keptUnknownJobs: 1,
      firstDay: "2025-03-14",
      lastDay: "2025-04-02",
      customers: 2,
      jobsWithoutPhone: 1,
    });
    expect(picture.leftOut.map((one) => [one.row, one.reason])).toEqual([
      [5, "does_not_add_up"],
      [6, "total"],
    ]);
    const [saved] = await db.admin`
      select (select count(*) from jobs.jobs where business_id = ${shop.businessId}) as jobs,
             (select count(*) from jobs.imports where business_id = ${shop.businessId}) as imports`;
    expect(saved).toEqual({ jobs: "0", imports: "0" });
  });

  it("Given the owner said yes, when it is imported, seen and undone, then History has the months, the job its row, and undo leaves nothing", async () => {
    const shop = await business();
    const { owner, businessId } = shop;
    const before = await get<{ months: HistoryMonth[] }>(
      owner,
      `/v1/history/months?businessId=${businessId}`,
    );
    const body = importBody(shop);
    const first = await done<{ import: JobImport }>(owner, "/v1/job-imports", body);
    expect(first.import).toMatchObject({
      id: body.id,
      fileName: "Old jobs.csv",
      jobs: 3,
      chargedCents: 39_000,
      newCustomers: 2,
      leftOutRows: 2,
    });

    // The answer got lost and the page sends it again.
    expect(await done(owner, "/v1/job-imports", body)).toEqual(first);
    const listed = await get<{ imports: JobImport[] }>(
      owner,
      `/v1/job-imports?businessId=${businessId}`,
    );
    expect(listed.imports).toEqual([first.import]);

    const { months } = await get<{ months: HistoryMonth[] }>(
      owner,
      `/v1/history/months?businessId=${businessId}`,
    );
    const month = (name: string) => months.find((one) => one.month === name);
    expect(month("2025-03")).toMatchObject({ jobsDone: 2, businessProfitCents: 20_000 });
    expect(month("2025-04")).toMatchObject({ jobsDone: 1, businessProfitCents: null });

    const [row] = await db.admin`
      select id from jobs.jobs where business_id = ${businessId} and import_row = 4`;
    const { job } = await get<{ job: JobDetail }>(
      owner,
      `/v1/jobs/${row?.id}?businessId=${businessId}`,
    );
    expect(job).toMatchObject({
      customer: null,
      imported: {
        fileName: "Old jobs.csv",
        sheet: "",
        row: 4,
        day: "2025-04-02",
        customerName: "No Phone Ned",
        amountCents: 5_000,
        keptCents: null,
      },
    });

    const again = await check(shop);
    expect(again.picture.problem?.code).toBe("no_jobs");
    expect(again.picture.leftOut.filter((one) => one.reason === "already_saved")).toHaveLength(3);
    expect(await errorOf(await post(owner, "/v1/job-imports", importBody(shop)))).toMatchObject({
      status: 409,
      code: "import_changed",
    });

    const undone = await done(owner, `/v1/job-imports/${body.id}/undo`, { businessId });
    expect(undone).toEqual({ jobs: 3, customers: 2 });
    expect(
      await get<{ months: HistoryMonth[] }>(owner, `/v1/history/months?businessId=${businessId}`),
    ).toEqual(before);
  });

  it("Given totals the owner did not see, or an open question, when it is imported, then it is refused and nothing is saved", async () => {
    const shop = await business();
    const other = importBody(shop, { seen: { jobs: 3, chargedCents: 39_001 } });
    expect(await errorOf(await post(shop.owner, "/v1/job-imports", other))).toMatchObject({
      status: 409,
      code: "import_changed",
    });
    const noDate = importBody(shop, { file: file("Customer,Price\nNina,100") });
    expect(await errorOf(await post(shop.owner, "/v1/job-imports", noDate))).toMatchObject({
      status: 409,
      code: "import_not_ready",
    });
    const { imports } = await get<{ imports: JobImport[] }>(
      shop.owner,
      `/v1/job-imports?businessId=${shop.businessId}`,
    );
    expect(imports).toEqual([]);
  });

  it("Given an import id of another business, then import_id_taken, and its import can't be undone from here", async () => {
    const [shop, other] = [await business(), await business()];
    const body = importBody(shop);
    await done(shop.owner, "/v1/job-imports", body);
    const taken = await post(other.owner, "/v1/job-imports", importBody(other, { id: body.id }));
    expect(await errorOf(taken)).toMatchObject({ status: 409, code: "import_id_taken" });
    const undo = await post(other.owner, `/v1/job-imports/${body.id}/undo`, {
      businessId: other.businessId,
    });
    expect((await errorOf(undo)).status).toBe(404);
  });

  it("Given a file that can't be read, then import_unreadable says why", async () => {
    const shop = await business();
    const ask = { businessId: shop.businessId, file: file("%PDF-1.7", "jobs.pdf") };
    expect(await errorOf(await post(shop.owner, "/v1/job-imports/check", ask))).toEqual({
      status: 422,
      code: "import_unreadable",
      why: "not_supported",
    });
  });

  it("Given a tech or a stranger, when they use any import route, then they can't", async () => {
    const shop = await business();
    const tech = await person();
    const [row] = await db.admin`select phone from auth.users where id = ${tech.userId}`;
    const { token } = await done<{ token: string }>(shop.owner, "/v1/invites", {
      businessId: shop.businessId,
      phone: `+${row?.phone}`,
      name: "Ann",
    });
    await done(tech, "/v1/invites/join", { token });
    const ann = { ...tech, bearer: (await db.tokenFor(tech.userId)).bearer };
    for (const who of [ann, await person()]) {
      const answers = [
        await post(who, "/v1/job-imports/check", importBody(shop)),
        await post(who, "/v1/job-imports", importBody(shop)),
        await post(who, `/v1/job-imports/${randomUUID()}/undo`, { businessId: shop.businessId }),
        await app.request(`/v1/job-imports?businessId=${shop.businessId}`, {
          headers: { authorization: `Bearer ${who.bearer}` },
        }),
      ];
      expect(answers.map((one) => one.status)).toEqual([403, 403, 403, 403]);
    }
  });

  it("Given a big Excel file, when it is checked and imported, then it fits the limits; without a login it is refused before it is read", async () => {
    const shop = await business();
    const many = 5_000;
    const workbook = await createSpreadsheetWriter().write({
      sheets: [
        {
          name: "Jobs",
          columns: ["Date", "Customer", "Phone", "Address", "Job", "Price", "Tech pay", "Notes"],
          rows: Array.from({ length: many }, (_, i) => [
            `2024-${String((i % 12) + 1).padStart(2, "0")}-${String((i % 28) + 1).padStart(2, "0")}`,
            `Customer ${i}`,
            `512555${String(i).padStart(4, "0")}`,
            `${i} Long Street Name, Austin, TX 78701`,
            "Rekey",
            100 + (i % 50),
            40,
            randomUUID(),
          ]),
        },
      ],
    });
    const f = { name: "Big.xlsx", base64: Buffer.from(workbook).toString("base64") };
    const body = { businessId: shop.businessId, file: f };
    expect(JSON.stringify(body).length).toBeGreaterThan(MAX_BODY_BYTES);
    expect((await post(null, "/v1/job-imports/check", body)).status).toBe(401);

    const { picture } = await check(shop, f);
    expect(picture.check).toMatchObject({ jobs: many, customers: many });
    const saved = await done<{ import: JobImport }>(shop.owner, "/v1/job-imports", {
      ...body,
      id: randomUUID(),
      seen: { jobs: many, chargedCents: picture.check?.chargedCents },
    });
    expect(saved.import).toMatchObject({ jobs: many, newCustomers: many });
    const undone = await done(shop.owner, `/v1/job-imports/${saved.import.id}/undo`, {
      businessId: shop.businessId,
    });
    expect(undone).toEqual({ jobs: many, customers: many });
  }, 60_000);
});
