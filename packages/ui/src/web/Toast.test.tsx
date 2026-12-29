// @vitest-environment happy-dom
// B343: the web Toast (Base UI): a polite live region, show and close.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { type ToastInput, ToastProvider, useToast } from "./index";

const shows: unknown[] = [];

function Show({ input }: { input: ToastInput }) {
  const toast = useToast();
  shows.push(toast.show);
  return (
    <button type="button" onClick={() => toast.show(input)}>
      Show
    </button>
  );
}

function mount(input: ToastInput) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() =>
    root.render(
      <ToastProvider label="Notifications" closeLabel="Dismiss">
        <Show input={input} />
      </ToastProvider>,
    ),
  );
  return {
    host,
    region: () => document.querySelector<HTMLElement>('[aria-label="Notifications"]'),
    done: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

describe("@jovi/ui/web Toast", () => {
  it('Given ToastProvider label="Notifications", then a region named "Notifications" is a polite live region', () => {
    const view = mount({ title: "Saved" });
    const region = view.region();
    expect(region?.getAttribute("role")).toBe("region");
    expect(region?.getAttribute("aria-live")).toBe("polite");
    view.done();
  });

  it("Given a render after a toast shows, then useToast().show is the same function (safe in effect deps)", () => {
    shows.length = 0;
    const view = mount({ title: "Saved" });
    act(() => view.host.querySelector("button")?.click());
    expect(shows.length).toBeGreaterThan(1);
    expect(new Set(shows).size).toBe(1);
    view.done();
  });

  it("Given useToast().show({ title, description, tone }), then the toast shows its title, description and the tone's mark (a check for success), with a close button named closeLabel that removes it", async () => {
    const view = mount({ title: "Job closed", description: "$185.00 split", tone: "success" });
    act(() => view.host.querySelector("button")?.click());
    const region = view.region();
    expect(region?.textContent).toContain("Job closed");
    expect(region?.textContent).toContain("$185.00 split");
    expect(region?.innerHTML).toContain("text-status-success");
    const close = region?.querySelector<HTMLElement>('button[aria-label="Dismiss"]');
    expect(close).not.toBeNull();
    await act(async () => {
      close?.click();
      await new Promise((done) => setTimeout(done, 50));
    });
    expect(view.region()?.textContent).not.toContain("Job closed");
    view.done();
  });

  // Spec: agent-os/specs/2026-12-27-0140-web-getting-around (After Assign).
  it("Given an action, then its button does it once and closes the toast", async () => {
    let presses = 0;
    const action = {
      label: "Change",
      onPress: () => {
        presses += 1;
      },
    };
    const view = mount({ title: "Lucy Hart sent to Chris", action });
    act(() => view.host.querySelector("button")?.click());
    const change = [...(view.region()?.querySelectorAll("button") ?? [])].find(
      (one) => one.textContent === "Change",
    );
    await act(async () => {
      change?.click();
      await new Promise((done) => setTimeout(done, 50));
    });
    expect(presses).toBe(1);
    expect(view.region()?.textContent).not.toContain("Lucy Hart");
    view.done();
  });

  // B931, spec 2026-12-28-1400-servlex-look.
  it("Given the new look, then the toast is dark and all on it is light", () => {
    const view = mount({
      title: "Lucy Hart sent to Chris",
      description: "2:15 PM",
      tone: "success",
      action: { label: "Change", onPress: () => undefined },
    });
    act(() => view.host.querySelector("button")?.click());
    const toast = view.region()?.firstElementChild;

    expect(toast?.className).toContain("look:bg-text-primary");
    const words = [...(toast?.querySelectorAll("h2, p, button, span:has(> svg)") ?? [])];
    expect(words.length).toBeGreaterThanOrEqual(5);
    for (const word of words) expect(word.className).toContain("look:text-text-on-action");
    for (const button of toast?.querySelectorAll("button") ?? [])
      expect(button.className).toContain("look:focus-visible:outline-text-on-action");
    view.done();
  });

  it("Given no action, then the toast has only its close button", () => {
    const view = mount({ title: "Saved" });
    act(() => view.host.querySelector("button")?.click());
    expect(view.region()?.querySelectorAll("button")).toHaveLength(1);
    view.done();
  });
});
