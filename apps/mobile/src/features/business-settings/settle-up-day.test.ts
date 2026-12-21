// Spec: agent-os/specs/2026-12-21-0630-settle-up-day (B195), acceptance.md "Phone: Business
// settings (Me tab)". Design 268:9263 (Business settings / Settle-up day / Sheet). The row and the
// sheet are thin; what they show and send is decided in settle-up-day.ts (plain TS). Assumed door
// of that file:
//   settleUpRow(businesses, business): the Me row { businessId, label, value } or null; null
//     without business.manage (display only, the API checks)
//   settleUpSheet({ saved: SettleUpDay, picked: weekday, timeZone, now }): title, body,
//     days: { weekday, name, hint: string | null, checked }[] Monday to Sunday,
//     summary: { closesLabel, closesOn, everyLabel, every }, save: { label }
//     The saved day shows the API's nextOn; another pick is previewed with nextSettleUpOn
//   saveSettleUpDay({ call, businessId, saved, picked, forget }): sends updateBusinessDetails with
//     only { settleUpWeekday }. forget(queryKey) drops a cached read so it is asked again
//     -> { kind: "unchanged", closes: true } (nothing sent)
//      | { kind: "saved", closes: true, row } (row: the new day's name)
//      | { kind: "gone", closes: true, hideRow: true } (403 or 404)
//      | { kind: "offline" | "failed", closes: false, picked, text }
import type { ApiResult, BusinessDetails, SettleUpDay } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { saveSettleUpDay, settleUpRow, settleUpSheet } from "./settle-up-day";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
// Monday, Dec 21, 2026, 10:00 in New York.
const NOW = new Date("2026-12-21T15:00:00Z");
const ZONE = "America/New_York";
const FRIDAY: SettleUpDay = { weekday: 5, nextOn: "2026-12-25" };

const business = (settleUp: SettleUpDay = FRIDAY): BusinessDetails => ({
  id: BUSINESS,
  name: "Key Pro",
  phone: null,
  address: null,
  timeZone: ZONE,
  googlePlace: null,
  settleUp,
});

type Answer = ApiResult<unknown>;
const ok = (value: unknown): Answer => ({ ok: true, value });
const failure = (code: string, status?: number): Answer => ({
  ok: false,
  error: { code, message: code },
  ...(status === undefined ? {} : { status }),
});

/** Stands in for api.call: answers updateBusinessDetails and keeps what was sent. */
function saveSetup(answer: Answer) {
  const sent: { routeId: string; input: unknown }[] = [];
  const forgotten: unknown[] = [];
  const call = async (route: { id: string }, input: unknown) => {
    sent.push({ routeId: route.id, input });
    return answer;
  };
  const save = (picked: number, saved = 5) =>
    saveSettleUpDay({
      call: call as never,
      businessId: BUSINESS,
      saved,
      picked,
      forget: async (queryKey: readonly unknown[]) => {
        forgotten.push(queryKey);
      },
    });
  return { save, sent, forgotten };
}

const sheet = (picked: number, saved: SettleUpDay = FRIDAY) =>
  settleUpSheet({ saved, picked, timeZone: ZONE, now: NOW });

interface Fs {
  readFileSync(path: URL, encoding: "utf8"): string;
  existsSync(path: URL): boolean;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const meTab = new URL("../../app/(tabs)/me.tsx", import.meta.url);

describe("Settle-up day row on the Me tab", () => {
  it('Given the owner, when the Me tab shows, then the business settings card has a "Settle-up day" row reading "Friday" (the saved day)', () => {
    const businesses = { [BUSINESS]: ["business.manage", "team.manage"] };

    const row = settleUpRow(businesses, business());

    expect(row).toEqual({ businessId: BUSINESS, label: "Settle-up day", value: "Friday" });
    expect(fs.readFileSync(meTab, "utf8")).toMatch(
      /import \{[^}]*\bSettleUpDayLink\b[^}]*\} from "\.\.\/\.\.\/features\/business-settings"/,
    );
  });

  it('Given a tech or dispatcher (no `business.manage`), when the Me tab shows, then there is no "Settle-up day" row', () => {
    const tech = { [BUSINESS]: ["job.accept", "job.view_own"] };
    const dispatcher = { [BUSINESS]: ["job.create", "job.assign", "job.view_all"] };

    const rows = [settleUpRow(tech, business()), settleUpRow(dispatcher, business())];

    expect(rows).toEqual([null, null]);
  });
});

describe("Settle-up day sheet", () => {
  it('Given the owner taps the row, when the sheet opens, then it reads "Settle-up day", "The day each week you square up with your techs. Past settle-ups stay as they are. You still close each one yourself.", lists Monday to Sunday with "Default" under Friday and a check on the saved day', () => {
    const shown = sheet(5);

    expect(shown.title).toBe("Settle-up day");
    expect(shown.body).toBe(
      "The day each week you square up with your techs. Past settle-ups stay as they are. You still close each one yourself.",
    );
    expect(shown.days.map((d) => [d.weekday, d.name, d.hint, d.checked])).toEqual([
      [1, "Monday", null, false],
      [2, "Tuesday", null, false],
      [3, "Wednesday", null, false],
      [4, "Thursday", null, false],
      [5, "Friday", "Default", true],
      [6, "Saturday", null, false],
      [0, "Sunday", null, false],
    ]);
  });

  it('Given the sheet with Friday saved, when it shows, then the summary reads "This week closes" "Fri, Dec 25" and "Then every" "Friday"', () => {
    const shown = sheet(5);

    expect(shown.summary).toEqual({
      closesLabel: "This week closes",
      closesOn: "Fri, Dec 25",
      everyLabel: "Then every",
      every: "Friday",
    });
  });

  it('Given the owner taps Monday, when the sheet updates, then the check moves to Monday and the summary reads "Mon, Dec 21" and "Monday", before anything is saved', () => {
    const { sent } = saveSetup(ok({ business: business() }));

    const shown = sheet(1);

    expect(shown.days.filter((d) => d.checked).map((d) => d.name)).toEqual(["Monday"]);
    expect(shown.summary.closesOn).toBe("Mon, Dec 21");
    expect(shown.summary.every).toBe("Monday");
    expect(sent).toEqual([]);
  });
});

describe("Saving the settle-up day", () => {
  it('Given the owner picked Monday, when they press Save, then one PATCH is sent with only `{ settleUpWeekday: 1 }`, the sheet closes and the row reads "Monday"', async () => {
    const { save, sent, forgotten } = saveSetup(
      ok({ business: business({ weekday: 1, nextOn: "2026-12-21" }) }),
    );

    const outcome = await save(1);

    expect(sent).toEqual([
      {
        routeId: "updateBusinessDetails",
        input: { params: { businessId: BUSINESS }, body: { settleUpWeekday: 1 } },
      },
    ]);
    expect(outcome).toEqual({ kind: "saved", closes: true, row: "Monday" });
    // History asks again for its settle-up date (acceptance "Phone: History").
    expect(forgotten).toContainEqual(["historyMonths", BUSINESS]);
  });

  it("Given the saved day is picked again, when they press Save, then nothing is sent and the sheet closes", async () => {
    const { save, sent } = saveSetup(ok({ business: business() }));

    const outcome = await save(5, 5);

    expect(sent).toEqual([]);
    expect(outcome).toEqual({ kind: "unchanged", closes: true });
  });

  it("Given the save fails (offline, 5xx), when the answer lands, then the sheet stays open with the picked day and an error line, and the row keeps the old day", async () => {
    const offline = saveSetup(failure("service_unavailable", 503));
    const failed = saveSetup(failure("internal_error", 500));

    const away = await offline.save(1);
    const broken = await failed.save(1);

    expect(away).toMatchObject({ kind: "offline", closes: false, picked: 1 });
    expect(broken).toMatchObject({ kind: "failed", closes: false, picked: 1 });
    expect("text" in away && away.text).toBeTruthy();
    expect("text" in broken && broken.text).toBeTruthy();
    expect("row" in away || "row" in broken).toBe(false);
    expect([...offline.forgotten, ...failed.forgotten]).toEqual([]);
  });

  it("Given the save answers 403 or 404, when it lands, then the sheet closes and the row is hidden (no longer allowed)", async () => {
    const refused = saveSetup(failure("permission_denied", 403));
    const missing = saveSetup(failure("not_found", 404));

    const outcomes = [await refused.save(1), await missing.save(1)];

    expect(outcomes).toEqual([
      { kind: "gone", closes: true, hideRow: true },
      { kind: "gone", closes: true, hideRow: true },
    ]);
  });
});
