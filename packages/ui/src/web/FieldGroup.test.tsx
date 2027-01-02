// @vitest-environment happy-dom
// B1034, spec 2027-01-02-0945-new-job-and-who-goes: New job's rows, the sheet a row opens and the wheel of the time.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CountRow, FieldGroup, IconField, Input, OpenRow, TurnWheel } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const press = (element: Element | null | undefined) =>
  act(async () => (element as HTMLElement).click());
const sheet = () => document.querySelector('[role="dialog"]');

function Locks() {
  const [count, setCount] = useState("1");
  return (
    <CountRow
      label="Locks"
      value={count}
      onValueChange={setCount}
      lessLabel="One less"
      moreLabel="One more"
    />
  );
}

function Hour() {
  const [hour, setHour] = useState("10");
  return (
    <TurnWheel
      columns={[
        { id: "h", label: "Hour", values: ["10", "11", "12"], picked: hour, onPick: setHour },
      ]}
    />
  );
}

describe("The rows", () => {
  it("Given an empty field and an empty row, then each has its name and Add; given a value, then the value and no Add", () => {
    const draw = (value: string) =>
      act(() =>
        root.render(
          <FieldGroup>
            <IconField icon="tag" add="Add">
              <Input label="Price" placeholder="Price" value={value} readOnly />
            </IconField>
            <OpenRow icon="megaphone" label="Source" value={value} add="Add">
              {() => null}
            </OpenRow>
          </FieldGroup>,
        ),
      );
    draw("");
    expect(host.querySelector("input")?.placeholder).toBe("Price");
    expect(host.querySelector("button")?.textContent).toBe("SourceAdd");
    draw("Google");
    expect(host.querySelector("button")?.textContent).toBe("Source Google");
  });

  it("Given a row is pressed, then its sheet opens over the page, and a pick there can close it", async () => {
    act(() =>
      root.render(
        <OpenRow icon="megaphone" label="Source" value="" add="Add">
          {(close) => (
            <button type="button" onClick={close}>
              Google
            </button>
          )}
        </OpenRow>,
      ),
    );
    await press(host.querySelector("button"));
    expect(sheet()?.getAttribute("aria-label")).toBe("Source");
    await press(sheet()?.querySelector("button"));
    expect(host.querySelector("button")?.getAttribute("aria-expanded")).toBe("false");
  });

  it("Given a count of 1, then less is off; given more is pressed, then 2", async () => {
    act(() => root.render(<Locks />));
    const field = host.querySelector("input");
    expect(host.querySelector<HTMLButtonElement>('[aria-label="One less"]')?.disabled).toBe(true);
    await press(host.querySelector('[aria-label="One more"]'));
    expect(field?.value).toBe("2");
  });
});

describe("The wheel", () => {
  it("Given the arrow keys or a press, then the value turns, is read aloud, and stops at the ends", async () => {
    act(() => root.render(<Hour />));
    const wheel = host.querySelector('[role="spinbutton"]');
    const key = (name: string) =>
      act(() => {
        wheel?.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
      });
    const said = () => wheel?.getAttribute("aria-valuetext");
    key("ArrowUp");
    expect(said()).toBe("10");
    key("ArrowDown");
    expect(said()).toBe("11");
    await press(host.querySelector('[data-value="12"]'));
    key("ArrowDown");
    expect(said()).toBe("12");
  });
});
