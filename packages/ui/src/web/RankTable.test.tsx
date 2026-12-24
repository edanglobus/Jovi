// Spec: agent-os/specs/2026-12-24-0730-web-customers-come-back (Real browser): three long numbers on a phone.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RankTable } from "./index";

const columns = ["Customer", "Jobs", "Last job", "Charged"];
const cells = [{ text: "9" }, { text: "September 2025" }, { text: "$123,456" }];
const rows = [{ id: "1", label: "Hill Country Rentals and Property Management", cells }];

describe("@jovi/ui/web RankTable", () => {
  it("Given `nameOnTop`, then the name takes its own line when narrow; else three numbers stay beside it", () => {
    const folded = renderToStaticMarkup(<RankTable columns={columns} rows={rows} nameOnTop />);
    const beside = renderToStaticMarkup(<RankTable columns={columns} rows={rows} />);

    expect(folded).toMatch(/<th scope="row" class="[^"]*@max-\[460px\]:col-span-full/);
    expect(beside).not.toContain("@max-[460px]");
  });
});
