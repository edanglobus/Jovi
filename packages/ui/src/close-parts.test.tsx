// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B903): the parts that close a job in the new look.
import { describe, expect, it, vi } from "vitest";
import { mount, press, readAloud } from "../testing/phone";
import { AnswerTiles, BluePage, BottomSheet } from "./index";

vi.mock("./haptic", () => ({ haptic: vi.fn() }));
const insets = { top: 59, bottom: 34 };

describe("BottomSheet", () => {
  it("Given a question, then its title is a heading, and the X or a press beside it closes it once", () => {
    const onPress = vi.fn();
    const view = mount(
      <BottomSheet
        title="How did Lucy pay $160?"
        line="You keep $56.00"
        close={{ label: "Cancel", onPress }}
        insets={insets}
      >
        {null}
      </BottomSheet>,
    );
    expect(view.one("heading").textContent).toBe("How did Lucy pay $160?");
    expect(view.one("button").getAttribute("aria-label")).toBe("Cancel");
    press(view.one("button"));
    press(view.host.querySelector('[aria-hidden="true"]') as HTMLElement);
    expect(onPress).toHaveBeenCalledTimes(2);
    view.done();
  });
});

describe("AnswerTiles", () => {
  const answers = [
    { id: "cash", label: "Cash" },
    { id: "card", label: "Card" },
  ] as const;

  it("Given a press, then it gives the answer; while one is on its way, no other can be given", () => {
    const onAnswer = vi.fn();
    const tiles = (parts: object) => (
      <AnswerTiles label="How they paid" answers={answers} onAnswer={onAnswer} {...parts} />
    );
    const view = mount(tiles({}));
    expect(view.one("group").getAttribute("aria-label")).toBe("How they paid");
    press(view.all("button")[1] as HTMLElement);
    expect(onAnswer).toHaveBeenCalledWith("card");

    view.show(tiles({ disabled: true, working: "card" }));
    press(view.all("button")[0] as HTMLElement);
    expect(onAnswer).toHaveBeenCalledTimes(1);
    expect(view.all("button").map((one) => one.getAttribute("aria-busy"))).toEqual([
      "false",
      "true",
    ]);
    view.done();
  });

  // Seen in QA: "Tom has it" stands where "Venmo" stood, so a fast double press answered both.
  it("Given a fast double press, then the next question isn't answered by it, and a slower press answers", () => {
    vi.useFakeTimers();
    const onWho = vi.fn();
    const how = mount(<AnswerTiles label="How they paid" answers={answers} onAnswer={vi.fn()} />);
    press(how.all("button")[0] as HTMLElement);
    how.done();
    const who = mount(<AnswerTiles label="Who has it" answers={answers} onAnswer={onWho} />);
    vi.advanceTimersByTime(200);
    press(who.all("button")[0] as HTMLElement);
    expect(onWho).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    press(who.all("button")[0] as HTMLElement);
    expect(onWho).toHaveBeenCalledWith("cash");
    who.done();
    vi.useRealTimers();
  });

  // B957: where the answer waits for its own button, the picked one shows.
  it("Given an answer that is picked, then they are a choice of one, and only that one is on", () => {
    const view = mount(
      <AnswerTiles label="How they paid" answers={answers} picked="card" onAnswer={vi.fn()} />,
    );
    expect(view.all("radio").map((one) => one.getAttribute("aria-checked"))).toEqual([
      "false",
      "true",
    ]);
    view.done();
  });
});

describe("BluePage", () => {
  it("Given cash with the tech, then each amount is read with what it is", () => {
    const view = mount(
      <BluePage
        title="$56.00"
        line="is yours."
        notes={[]}
        rows={[
          { label: "Cash with you", value: "$160.00" },
          { label: "For Key Pro, when you settle up", value: "$104.00" },
        ]}
        action={{ label: "Next job", onPress: vi.fn() }}
        insets={insets}
      />,
    );
    expect(readAloud(view.host)).toBe(
      "$56.00 is yours. Cash with you $160.00 For Key Pro, when you settle up $104.00 Next job",
    );
    view.done();
  });

  it("Given a closed job, then a screen reader hears what is yours and the one button", () => {
    const onPress = vi.fn();
    const view = mount(
      <BluePage
        title="$56.00"
        line="is yours. The job is closed."
        notes={["You owe the business $104.00."]}
        action={{ label: "Next job", onPress }}
        insets={insets}
      />,
    );
    expect(readAloud(view.host)).toBe(
      "$56.00 is yours. The job is closed. You owe the business $104.00. Next job",
    );
    press(view.one("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
    view.done();
  });
});
