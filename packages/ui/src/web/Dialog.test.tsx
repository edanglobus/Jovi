// @vitest-environment happy-dom
// B343: the web Dialog (Base UI): role, name, description, trigger. Escape, focus trap and
// return focus run in a real browser (visual/keys.spec.ts).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { Button, Dialog, DrawerPicks } from "./index";

function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
    rerender: (next: React.ReactElement) => act(() => root.render(next)),
    done: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

const byId = (id: string | null | undefined) => (id ? document.getElementById(id) : null);

describe("@jovi/ui/web Dialog", () => {
  it('Given open and title, then a role="dialog" named by the title and described by description shows, with children and footer; given role="alertdialog", then that role', () => {
    const view = mount(
      <Dialog
        open
        title="Invite a tech"
        description="They get a text with a link."
        footer={<Button>Send invite</Button>}
      >
        <p>Phone number</p>
      </Dialog>,
    );
    const dialog = document.querySelector('[role="dialog"]');
    expect(byId(dialog?.getAttribute("aria-labelledby"))?.textContent).toBe("Invite a tech");
    expect(byId(dialog?.getAttribute("aria-describedby"))?.textContent).toBe(
      "They get a text with a link.",
    );
    expect(dialog?.textContent).toContain("Phone number");
    expect(dialog?.textContent).toContain("Send invite");
    view.done();

    const alert = mount(<Dialog open role="alertdialog" title="Tech busy" />);
    expect(document.querySelector('[role="alertdialog"]')).not.toBeNull();
    alert.done();
  });

  // B928, spec 2026-12-28-1400-servlex-look
  it("Given the new look, then the card is gray, its groups and quiet buttons are white and the buttons share the row", () => {
    const view = mount(
      <Dialog open title="Cancel this job?" footer={<Button variant="secondary">Keep job</Button>}>
        <DrawerPicks
          label="Why"
          items={[{ id: "other", name: "Other" }]}
          onPick={() => undefined}
        />
      </Dialog>,
    );
    const card = document.querySelector("[data-dialog]");
    const keep = card?.querySelector("button:last-child");

    expect(card?.className).toContain("look:bg-bg-hover");
    expect(card?.querySelector('[role="radiogroup"]')?.className).toContain(
      "look:in-data-dialog:bg-bg-surface",
    );
    expect(keep?.className).toContain("look:in-data-dialog:bg-bg-surface");
    expect(keep?.parentElement?.className).toContain("look:*:not-only:flex-1");
    view.done();
  });

  it('Given an icon, then its tile keeps its round shape in a short window (it never shrinks); given iconTone="danger", then the tile and icon are red', () => {
    const plain = mount(<Dialog open title="Tech busy" icon="warning" />);
    const tile = () => document.querySelector('[role="dialog"] > [aria-hidden="true"]');
    expect(tile()?.className).toContain("shrink-0");
    expect(tile()?.className).toContain("bg-bg-selected");
    plain.done();

    const danger = mount(<Dialog open title="Delete it?" icon="x" iconTone="danger" />);
    expect(tile()?.className).toContain("bg-status-danger-bg");
    expect(tile()?.className).toContain("text-status-danger");
    danger.done();
  });

  it("Given a short or zoomed window, then the card is at most the window's height and scrolls, so the footer buttons stay reachable", () => {
    const view = mount(<Dialog open title="Invite a tech" footer={<Button>Send invite</Button>} />);
    const card = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(card?.className).toContain("max-h-full");
    expect(card?.className).toContain("overflow-y-auto");
    view.done();
  });

  it("Given a trigger, when it is clicked, then the dialog opens and onOpenChange gets true", () => {
    const onOpenChange = vi.fn();
    const view = mount(
      <Dialog title="Invite a tech" trigger={<Button>Invite</Button>} onOpenChange={onOpenChange}>
        <p>Phone number</p>
      </Dialog>,
    );
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    const trigger = view.host.querySelector("button");
    expect(trigger?.textContent).toBe("Invite");
    act(() => trigger?.click());
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(true);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Phone number");
    view.done();
  });

  it("Given `returnTo`, when the dialog closes, then the focus goes to that element, or back to what had it when it answers null", async () => {
    const seen = [];
    for (const answers of [true, false]) {
      const node = (open: boolean) => (
        <>
          <button type="button">Opener</button>
          <button type="button">Panel</button>
          {open ? (
            <Dialog
              open
              title="Erase it?"
              returnTo={() => (answers ? (view.host.querySelectorAll("button")[1] ?? null) : null)}
            />
          ) : null}
        </>
      );
      const view = mount(node(false));
      act(() => view.host.querySelector("button")?.focus());
      view.rerender(node(true));
      await act(() => new Promise((done) => setTimeout(done, 50)));
      view.rerender(node(false));
      await act(() => new Promise((done) => setTimeout(done, 50)));
      seen.push(document.activeElement?.textContent);
      view.done();
    }

    expect(seen).toEqual(["Panel", "Opener"]);
  });
});
