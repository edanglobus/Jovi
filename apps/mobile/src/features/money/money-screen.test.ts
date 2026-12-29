// Spec: agent-os/specs/2026-12-23-1433-phone-money-v4 (B381): how the Money page is wired. Screens
// don't load in node, so they are read from disk; the rules are in owner-balances.test.ts,
// settle.test.ts and each Look back feature's own test.
import { describe, expect, it } from "vitest";
import { en } from "../../i18n/en";
import { balancesTotal } from "./owner-balances";

interface Entry {
  name: string;
  isDirectory(): boolean;
}
// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { withFileTypes: true }): Entry[];
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const src = new URL("../../", import.meta.url);
/** The file's code without comments; a file that is not there yet is empty. */
const read = (path: string) => {
  const url = new URL(path, src);
  if (!fs.existsSync(url)) return "";
  return fs.readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");
};
/** Every code file of a folder, without its tests. */
const files = (dir: string): string[] =>
  fs.readdirSync(new URL(`${dir}/`, src), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [path] : [];
  });
/** Where each text first shows in the code; -1 when it doesn't. */
const places = (code: string, texts: string[]) => texts.map((text) => code.indexOf(text));
const inOrder = (at: number[]) => {
  expect(at).not.toContain(-1);
  expect(at).toEqual([...at].sort((a, b) => a - b));
};

const screen = () => read("features/money/screens/MoneyScreen.tsx");
const owner = () => read("features/money/components/OwnerBalances.tsx");
const lookBack = () => read("features/money/components/LookBack.tsx");

describe("the page", () => {
  it("Given the page, then it scrolls as one, with the tab bar's room under it", () => {
    const route = read("app/(tabs)/money.tsx");
    const parts = files("features/money/components").map(read).join("\n");

    expect(route).toMatch(/<MoneyScreen \/>/);
    expect(screen()).toMatch(/<TabScreen\b[^>]*tab="money"/);
    expect(screen()).not.toMatch(/<TabScreen\b[^>]*\bisList\b/);
    expect(screen() + parts).not.toMatch(/<(ScrollView|FlatList|SectionList)\b/);
  });

  it("Given the page, then its parts come from `moneyParts` and the settle-up day from the business-settings door", () => {
    expect(screen()).toContain("moneyParts(");
    expect(screen()).toContain("<LookBack");
    expect(screen()).toMatch(/<TabScreen\b[^>]*subtitle=/);
    const money = files("features/money").map(read).join("\n");
    expect(money).toMatch(/from "(\.\.\/)+business-settings"/);
    // One read, one key: a new day set in Me shows here.
    expect(money).not.toContain("businessDetails");
  });
});

describe("who owes you", () => {
  it("Given balances, then the total card comes before the Settle up rows", () => {
    inOrder(places(owner(), ["<AmountCard", "<GroupCard", "<ListRow"]));
  });

  it("Given a tap on the row beside the button, then that tech's balance and lines open, as today", () => {
    const row = owner().split("<ListRow")[1] ?? "";

    // With `end`, ListRow makes only the words the button, so Settle up stays its own.
    expect(row).toMatch(/onPress=\{[\s\S]*?`\/balances\/\$\{businessId\}\/\$\{row\.techId\}`/);
    expect(row).toMatch(/end=\{/);
    expect(row).toMatch(/<Button\b/);
    expect(row).toContain("settle.spoken");
  });

  it("Given a failure or a refusal, then the line over the rows is a FormNote, before the Settle up card", () => {
    inOrder(places(owner(), ["<FormNote", "<GroupCard"]));
  });

  it("Given loading, offline or a failed read with no list, then Try again shows when it failed, and Look back still shows", () => {
    // Look back is its own part of the page, so no state of the balances can hide it.
    expect(owner()).toContain("<NotRead");
    expect(read("features/money/components/NotRead.tsx")).toContain('t("money.retry")');
    expect(owner()).toContain("refetch()");
    expect(owner()).not.toContain("LookBack");
    expect(screen()).toContain("<LookBack");
  });
});

describe("no balances yet (B561)", () => {
  it("Given no tech with a balance, then the total says $0.00 and the Settle up card says what goes there", () => {
    const code = owner();

    expect(balancesTotal([])).toEqual({ owedToYou: "$0.00", youOwe: null });
    expect(code).toMatch(/view\.state === "empty"/);
    expect(code).toContain("<NoBalances />");
    expect(read("features/money/components/NoBalances.tsx")).toMatch(
      /<EmptyRow\b[\s\S]*<OutlineRows avatar/,
    );
    expect(en["money.owner.empty"]).toBe("Each tech's balance shows here");
  });
});

describe("settling", () => {
  it("Given the tech's balance screen, then Settle up opens the same check", () => {
    const dialog = read("features/money/components/SettleConfirm.tsx");
    const tech = read("features/money/screens/TechBalanceScreen.tsx");

    expect(dialog).toMatch(/<SheetPage\b/);
    expect(tech).toContain("<SettleConfirm");
    expect(tech).toContain('t("money.owner.settleUp")');
    expect(owner() + screen()).toContain("<SettleConfirm");
  });

  it("Given the money is confirmed, then balances and that tech's lines are the reads asked again, and the haptic is the shared one", () => {
    const hook = read("features/money/hooks/use-settle.ts");

    expect(hook).toContain("settleDesk(");
    expect(hook).toContain("balancesKey(businessId)");
    expect(hook).toContain("ledgerLinesKey(businessId, techId)");
    expect(hook).toMatch(/import \{[^}]*\bhaptic\b[^}]*\} from "@jovi\/ui"/);
  });
});

describe("one desk above the screens", () => {
  it("Given Money and the tech's balance screen, then both ask the same desks, only the one in front shows the dialog, and leaving it closes the dialog", () => {
    const hook = read("features/money/hooks/use-settle.ts");

    expect(hook).toMatch(/^const desks = settleDesks\(sessionStore\)/m);
    expect(hook).toContain("useIsFocused()");
    expect(hook).toMatch(/useFocusEffect\([\s\S]*desk\.cancel/);
    expect(hook).not.toMatch(/useState|useReducer/);
  });

  it("Given another person on the phone, then no part of either screen is kept: the key has the person", () => {
    const tech = read("features/money/screens/TechBalanceScreen.tsx");

    expect(screen().match(/key=\{`\$\{userId\}\/\$\{businessId\}`\}/g)).toHaveLength(2);
    expect(tech).toMatch(/key=\{`\$\{signedIn\.userId\}\//);
  });
});

describe("large text", () => {
  it("Given large text, then a big amount shrinks to one line and never breaks in the middle", () => {
    // AmountCard keeps its amount on one line, and ListRow moves an amount under its words.
    for (const path of [
      "components/OwnerBalances.tsx",
      "components/BalanceCard.tsx",
      "screens/TechBalanceScreen.tsx",
    ]) {
      expect(read(`features/money/${path}`), path).toMatch(/<AmountCard\b/);
    }
    const card = fs.readFileSync(
      new URL("../../../packages/ui/src/components/AmountCard.tsx", src),
      "utf8",
    );
    expect(card).toMatch(/numberOfLines=\{1\}\s+adjustsFontSizeToFit/);
    expect(read("features/money/components/LedgerLines.tsx")).toMatch(
      /<ListRow\b[\s\S]*amount=\{line\.amount\}/,
    );
  });
});

describe("look back", () => {
  it("Given an owner, then Look back comes after Settle up with This month, My month, History and Settle-ups, each opening the screen it opened before", () => {
    const rows = [
      "insightsLookBack(",
      // A tech has My month in This month's place (B462).
      "myMonthLookBack(",
      "historyLookBack(",
      "settleUpsLookBack(",
      "mySettleUpsLookBack(",
    ];

    inOrder(places(read("features/money/look-back.ts"), rows));
    expect(lookBack()).toMatch(/<ListRow\b/);
    expect(lookBack()).toMatch(/\.push\(\w+\.href\)/);
  });

  it("Given the features behind Look back, then each door gives its row and the old button links are gone", () => {
    const doors = ["insights", "history", "settle-ups"].map((name) =>
      read(`features/${name}/index.ts`),
    );
    const app = files("features").map(read).join("\n");

    expect(doors[0]).toContain("insightsLookBack");
    expect(doors[0]).toContain("myMonthLookBack");
    expect(doors[1]).toContain("historyLookBack");
    expect(doors[2]).toMatch(/\bsettleUpsLookBack\b/);
    expect(doors[2]).toContain("mySettleUpsLookBack");
    expect(app).not.toMatch(/\b(InsightsLink|HistoryLink|SettleUpsLink|MySettleUpsLink)\b/);
  });
});

describe("the tech's view keeps working", () => {
  it('Given a tech, then the card shows the same balance words, lines, Show more and "Question a line" as before', () => {
    const card = files("features/money/components").map(read).join("\n");

    for (const part of [
      "t(`money.$" + "{kind}`)",
      't("money.lines.showMore")',
      "onAskFix={openQuestionLine(",
    ]) {
      expect(card).toContain(part);
    }
  });
});
