// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { AnswerTiles } from "./AnswerTiles";

const answers = [
  { id: "cash", label: "Cash" },
  { id: "card", label: "Card" },
] as const;

it("Given a question a press answers, then a press gives the answer, and none while it is off", () => {
  const onAnswer = vi.fn();
  const view = (isOff: boolean) =>
    mount(
      <AnswerTiles label="How they paid" answers={answers} onAnswer={onAnswer} disabled={isOff} />,
    );
  const on = view(false);
  expect(on.host.querySelector('[role="group"]')?.getAttribute("aria-label")).toBe("How they paid");
  on.host.querySelectorAll("button")[1]?.click();
  on.done();
  const off = view(true);
  off.host.querySelectorAll("button")[0]?.click();
  off.done();
  expect(onAnswer.mock.calls).toEqual([["card"]]);
});

it("Given an answer that waits for its button, then it is a choice of one with the picked one on", () => {
  const { host, done } = mount(
    <AnswerTiles label="How" answers={answers} picked="card" field onAnswer={vi.fn()} />,
  );
  const tiles = [...host.querySelectorAll('[role="radio"]')];
  expect(tiles.map((one) => one.getAttribute("aria-checked"))).toEqual(["false", "true"]);
  expect(host.textContent).toBe("HowCashCard");
  done();
});
