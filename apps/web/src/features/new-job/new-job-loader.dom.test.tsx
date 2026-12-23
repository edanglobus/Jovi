// Spec: agent-os/specs/2026-12-23-0017-web-new-job-short (Files): the form is a file of its own, so
// an old tab after a deploy may not find it.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NewJobDrawer } from "./components/NewJobLoader";

vi.mock("./components/NewJobForm", () => {
  throw new Error("the file is gone");
});

let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  root = createRoot(document.body.appendChild(document.createElement("div")));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

it("Given the form's file can't load, when New job is opened, then the panel says so with Reload the page, and X closes it", async () => {
  const onClose = vi.fn();
  await act(async () =>
    root.render(<NewJobDrawer businesses={{}} onClose={onClose} onLate={vi.fn()} />),
  );
  const panel = () => document.querySelector('[role="dialog"]');
  await vi.waitFor(() => expect(panel()).not.toBeNull());
  const buttons = [...(panel()?.querySelectorAll("button") ?? [])];

  await act(async () => buttons.find((one) => one.getAttribute("aria-label") === "Close")?.click());

  expect(panel()?.querySelector('[role="alert"]')?.textContent).toBe("We couldn't open the form.");
  expect(buttons.map((one) => one.textContent)).toContain("Reload the page");
  expect(onClose).toHaveBeenCalledOnce();
});
