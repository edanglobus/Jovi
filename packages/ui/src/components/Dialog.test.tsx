// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1433-phone-money-v4 (B381, large text). No layout here: how it looks
// is in the spec's visuals.
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { Dialog, QuestionsBelow } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

describe("@jovi/ui Dialog", () => {
  it("Given large text, then the words scroll, and why it failed and both buttons stay in sight outside the scroll", () => {
    const action = (label: string) => ({ label, onPress: vi.fn() });
    const view = mount(
      <Dialog
        inline
        visible
        title="Mark $310.00 as received?"
        body="Confirm that Dani paid you."
        failed="Couldn't complete settlement"
        main={action("Try again")}
        second={action("Cancel")}
        onClose={vi.fn()}
      />,
    );
    const scrolls = [...view.host.querySelectorAll<HTMLElement>("*")].find((one) =>
      /auto|scroll/.test(getComputedStyle(one).overflowY),
    );

    expect(scrolls?.textContent).toContain("Mark $310.00 as received?");
    expect(scrolls?.textContent).not.toMatch(/Couldn't complete|Try again|Cancel/);
    expect(view.host.textContent).toContain("Couldn't complete settlement");
    expect(view.all("button").map((one) => one.textContent)).toEqual(["Try again", "Cancel"]);
    view.done();
  });

  // Spec: agent-os/specs/2026-12-26-0430-phone-invoices (B563)
  it("Given `Dialog` with children, then they stand between its words and its buttons; without them it is as before", () => {
    const action = (label: string) => ({ label, onPress: vi.fn() });
    const drawn = (children?: ReactNode) => {
      const view = mount(
        <Dialog
          inline
          visible
          title="Mark invoice 1042 as paid?"
          body="This charges nothing."
          main={action("Confirm")}
          second={action("Cancel")}
          onClose={vi.fn()}
        >
          {children}
        </Dialog>,
      );
      const { textContent } = view.host;
      view.done();
      return textContent;
    };

    const words = "!Mark invoice 1042 as paid?This charges nothing.";
    expect(drawn("Cash or card")).toBe(`${words}Cash or cardConfirmCancel`);
    expect(drawn()).toBe(`${words}ConfirmCancel`);
  });

  // Spec: agent-os/specs/2026-12-27-1120-new-job-any-order (B858)
  it("Given `last`, then it stands under the other two buttons and a press runs only it", () => {
    const action = (label: string) => ({ label, onPress: vi.fn() });
    const [main, second, last] = [action("Finish later"), action("Throw it away"), action("Stay")];
    const view = mount(
      <Dialog
        inline
        visible
        title="Leave this job?"
        body="Nothing was sent."
        main={main}
        second={second}
        last={last}
        onClose={vi.fn()}
      />,
    );
    const buttons = view.all("button");

    expect(buttons.map((one) => one.textContent)).toEqual([
      "Finish later",
      "Throw it away",
      "Stay",
    ]);
    buttons[2]?.click();
    expect(last?.onPress).toHaveBeenCalledOnce();
    expect(main?.onPress).not.toHaveBeenCalled();
    view.done();
  });

  // Spec: agent-os/specs/2026-12-28-1400-servlex-look (B939)
  it.each([false, true])(
    "Given the Servlex look and a second way that is danger: %s, then the safe one is over the red one, there is no mark, and the X changes nothing",
    (danger) => {
      const [onMain, onSecond, onClose] = [vi.fn(), vi.fn(), vi.fn()];
      const view = mount(
        <QuestionsBelow isOn insets={{ top: 0, bottom: 0 }} closeLabel="Close">
          <Dialog
            inline
            visible
            title="Leave this job?"
            body="Nothing was sent."
            failed="Didn't work"
            main={{ label: "Finish later", onPress: onMain }}
            second={{ label: "Throw it away", onPress: onSecond, danger }}
            last={{ label: "Stay", onPress: onClose }}
            onClose={onClose}
          />
        </QuestionsBelow>,
      );
      const ways = danger ? ["Stay", "Throw it away"] : ["Throw it away", "Stay"];
      const buttons = view.all("button").filter((one) => one.textContent);

      expect(buttons.map((one) => one.textContent)).toEqual(["Finish later", ...ways]);
      expect(view.host.textContent).toContain("Leave this job?Nothing was sent.Didn't work");
      expect(view.host.textContent).not.toContain("!");
      view.host.querySelector<HTMLElement>('[aria-label="Close"]')?.click();
      expect(onClose).toHaveBeenCalledOnce();
      expect([onMain, onSecond].flatMap((one) => one.mock.calls)).toEqual([]);
      view.done();
    },
  );
});
