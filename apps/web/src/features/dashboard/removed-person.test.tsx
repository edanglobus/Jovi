// Spec: agent-os/specs/2026-12-19-1100-removed-person-label (B283, Web job rows): Dani was erased
// in Key Pro; her board job keeps her tech id and the API answers her name as null.
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { board, boardJob, NOW } from "../../../test/board.fake";
import { wordsOn } from "../../../test/react-tree";
import { DashboardPanel } from ".";

const DANI = "0193b6a0-7c00-7000-8000-0000000000a1";

/** Readable words of each Team jobs today row, in order. */
const tableRows = (html: string) =>
  [
    ...(html.match(/<tbody\b[^>]*>(.*?)<\/tbody>/s)?.[1] ?? "").matchAll(
      /<tr\b[^>]*>(.*?)<\/tr>/gs,
    ),
  ].map((match) => wordsOn(match[1] ?? ""));

describe("Removed person on the web dashboard", () => {
  it('Given Dani\'s job on today\'s board, when Olivia reads Team jobs today, then Tech shows "Removed person"; a job with no tech id still shows "No tech yet"', () => {
    const day = board({
      openNow: [boardJob({ status: "on_the_way", techId: DANI, techName: null })],
      today: [
        boardJob({
          status: "new",
          techId: null,
          techName: null,
          scheduledAt: "2026-12-15T22:00:00Z",
        }),
      ],
    });

    const rows = tableRows(
      renderToString(
        <DashboardPanel
          board={day}
          balances={null}
          state="ready"
          now={NOW}
          onRetry={() => undefined}
        />,
      ),
    );

    expect(rows).toHaveLength(2);
    expect(rows.flat()).toContain("Removed person");
    expect(rows.filter((row) => row.includes("No tech yet"))).toHaveLength(1);
  });
});
