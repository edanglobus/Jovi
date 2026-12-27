// B511 acceptance, phone side: a notice kind this app does not know, read through the real client.
// Spec: agent-os/specs/2026-12-23-1150-unknown-notice
import {
  type BusinessActions,
  createApiClient,
  listNotificationSettings,
  listNotifications,
  setNotificationSetting,
  valueOrThrow,
} from "@jovi/shared";
import { describe, expect, it, vi } from "vitest";
import { exportReadRequest, inboxRows, tapAction } from "./inbox";
import { changeAction, settingRows, settingsRequest, visibleSettings } from "./settings";

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const EXPORT = "0193b6a0-7c00-7000-8000-0000000000e1";
const NOW = new Date("2026-12-23T15:00:00.000Z");
const ZONE = "UTC";
const id = (end: string) => `0193b6a0-7c00-7000-8000-0000000000${end}`;

const sentRow = (over: Record<string, unknown> = {}) => ({
  id: id("d1"),
  businessId: A,
  category: "brand_new",
  jobId: JOB,
  createdAt: "2026-12-23T10:00:00.000Z",
  readAt: null,
  businessName: "Key Pro",
  jobTitle: "Rekey",
  jobNumber: null,
  amountCents: null,
  exportId: null,
  addedJob: null,
  ...over,
});

/** The real client, answered with this body. */
function clientWith(body: unknown) {
  const fetch = vi.fn(
    async (_url: string, _init: { method: string; body?: string }) =>
      new Response(JSON.stringify(body), { status: 200 }),
  );
  const client = createApiClient({
    baseUrl: "https://api.test",
    fetch,
    getAccessToken: async () => "token-1",
    onUnauthorized: () => undefined,
    newId: () => id("c3"),
  });
  return { client, fetch };
}

/** The rows the inbox gets when the API sends these. */
async function read(...items: unknown[]) {
  const { client } = clientWith({ items, nextCursor: null });
  return valueOrThrow(await client.call(listNotifications, {})).items;
}

async function readOne(over: Record<string, unknown> = {}) {
  const [row] = await read(sentRow(over));
  if (!row) throw new Error("no row");
  return row;
}

describe("Phone inbox (B511)", () => {
  it('Given a notice of an unknown kind with a job title, when its row is made, then the title is "Something new" and the line under it the job', async () => {
    const list = await read(sentRow());

    const { rows } = inboxRows(list, NOW, ZONE);

    expect(rows[0]?.title).toBe("Something new");
    expect(rows[0]?.subtitle).toBe("Rekey");
  });

  it('Given a notice of an unknown kind with no job title, when its row is made, then the title is "Something new"', async () => {
    const list = await read(sentRow({ jobTitle: null }));

    const { rows } = inboxRows(list, NOW, ZONE);

    expect(rows[0]?.title).toBe("Something new");
  });

  it("Given an unread notice of an unknown kind among others, when the inbox shows, then it is marked unread and counted", async () => {
    const seen = { category: "job_taken", readAt: "2026-12-23T11:00:00.000Z" };
    const list = await read(
      sentRow({ ...seen, id: id("d2") }),
      sentRow(),
      sentRow({ category: "job_stuck", id: id("d3") }),
    );

    const { rows, unreadCount } = inboxRows(list, NOW, ZONE);

    expect(rows.map((row) => row.unread)).toEqual([false, true, true]);
    expect(unreadCount).toBe(2);
  });

  it("Given an unread notice of an unknown kind with a job, when the person taps it, then it is marked read and the Today tab opens", async () => {
    const row = await readOne();

    const action = tapAction(row);

    expect(action).toEqual({ markRead: true, open: "/today" });
  });

  it("Given a notice of an unknown kind with no job, when the person taps it, then it is marked read and nothing opens", async () => {
    const row = await readOne({ jobId: null, jobTitle: null });

    const action = tapAction(row);

    expect(action).toEqual({ markRead: true, open: null });
  });

  it("Given a notice of an unknown kind that has an `exportId`, when its row is made, then no export is read", async () => {
    const row = await readOne({ exportId: EXPORT });

    const request = exportReadRequest(row);

    expect(request).toBeNull();
  });
});

describe("Phone settings (B511)", () => {
  const actions: BusinessActions = { [A]: ["job.accept", "job.view_all"] };
  const known = [
    { category: "job_reminder", audience: "tech", enabled: true, locked: false },
    { category: "job_taken", audience: "owner", enabled: false, locked: false },
  ] as const;
  const answer = {
    settings: [
      known[0],
      { category: "brand_new", audience: "owner", enabled: true, locked: false },
      known[1],
    ],
  };

  async function readSettings() {
    const { client } = clientWith(answer);
    const result = await client.call(listNotificationSettings, settingsRequest(A));
    return valueOrThrow(result).settings;
  }

  it("Given an answer with a kind the app does not know, when settings show, then the known switches show as before", async () => {
    const settings = await readSettings();

    const rows = settingRows(visibleSettings(settings, actions, A));

    expect(rows).toEqual(settingRows([...known]));
  });

  it("Given that answer, when the person turns a known switch off, then one change is sent, for that kind only", async () => {
    const settings = await readSettings();
    const saved = { ...known[0], enabled: false };
    const { client, fetch } = clientWith({ setting: saved });
    const action = changeAction(settings, A, "job_reminder", false);
    if (!action) throw new Error("no change");

    const { category, body } = action.request;
    const result = await client.call(setNotificationSetting, { params: { category }, body });

    expect(result).toEqual({ ok: true, value: { setting: saved } });
    expect(fetch.mock.calls.map(([url, init]) => [init.method, url, init.body])).toEqual([
      [
        "PUT",
        "https://api.test/v1/notification-settings/job_reminder",
        JSON.stringify({ businessId: A, enabled: false }),
      ],
    ]);
  });
});

describe("Permissions (B511)", () => {
  it("Given a caller who may not see the job of an unknown kind (`jobTitle` null), when the row shows on phone and web, then it names the business only, never the raw kind or the job's id", async () => {
    const list = await read(sentRow({ jobTitle: null }));

    const [row] = inboxRows(list, NOW, ZONE, new Map(), true).rows;

    expect([row?.title, row?.subtitle]).toEqual(["Something new", "Key Pro"]);
    expect(`${row?.title} ${row?.subtitle}`).not.toMatch(new RegExp(`brand_new|unknown|${JOB}`));
  });
});
