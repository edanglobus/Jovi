// @vitest-environment happy-dom
// B343: the web Dialog (Base UI): role, name, description, trigger. Escape, focus trap and
// return focus run in a real browser (visual/keys.spec.ts).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { Button, Dialog } from "./index";

function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return {
    host,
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
});
