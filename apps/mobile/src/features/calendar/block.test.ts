// Spec: agent-os/specs/2026-12-23-1432-job-text-and-address-rules (B531)
// The app has no component test runner. The block has no hooks, so it is called as a plain function
// and the test reads the tree it gives back.
import type { CalendarJob } from "@jovi/shared";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { Block } from "./components/Block";

vi.mock("react-native", () => ({
  StyleSheet: { create: (styles: unknown) => styles },
  Text: "Text",
  View: "View",
}));
// The real door loads React Native; only the numbers for the styles are read here.
vi.mock("@jovi/ui", () => {
  const any: unknown = new Proxy({}, { get: () => ({}) });
  return { colors: any, radius: any, space: any, textStyles: any, hues: any };
});

const job = (address: string): CalendarJob => ({
  id: "0193b6a0-7c00-7000-8000-0000000000c1",
  status: "accepted",
  urgent: false,
  techId: "0193b6a0-7c00-7000-8000-0000000000a1",
  jobType: { name: "Car lockout", icon: "car" },
  address,
  start: "2026-12-14T15:00:00.000Z",
  minutes: 30,
  quotedPriceCents: null,
  offeredTo: 0,
  customerName: null,
  lateSince: null,
  techPhone: null,
});

type Props = { children?: ReactNode; accessibilityLabel?: string };

/** The text of every Text under a node, in order: one entry per line on the block. */
function linesOf(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(linesOf);
  if (!isValidElement<Props>(node)) return [];
  if ((node.type as unknown) === "Text") return [String(node.props.children)];
  return linesOf(node.props.children);
}

function draw(address: string) {
  const block = Block({ job: job(address), style: {} }) as ReactElement<Props>;
  return { label: block.props.accessibilityLabel, lines: linesOf(block) };
}

describe("phone calendar block", () => {
  it("Given a job with an address, when the phone block draws, then its label and second line have it, as before", () => {
    const block = draw("1 Main St");

    expect(block).toEqual({
      label: "Car lockout, 1 Main St",
      lines: ["Car lockout", "1 Main St"],
    });
  });

  it("Given a job with no address, when the phone block draws, then its label is the job type alone and there is no second line", () => {
    const block = draw("");

    expect(block).toEqual({ label: "Car lockout", lines: ["Car lockout"] });
  });
});
