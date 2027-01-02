// @vitest-environment happy-dom
// Spec: agent-os/specs/2027-01-02-0945-new-job-and-who-goes (the line of the field being typed in)
import { act } from "react";
import { expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { FieldRow } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

it("Given a row is typed in, then one thin soft line is around it; given the person moves on, then none", () => {
  const view = mount(
    <FieldRow icon="user" label="Name" value="Kevin" onChangeText={() => undefined} />,
  );
  const line = () =>
    view.host
      .querySelector("[data-class*=border-border-focus]")
      ?.getAttribute("data-class")
      ?.split(" ");
  const field = view.host.querySelector("input") as HTMLInputElement;
  expect(line()).toBeUndefined();

  act(() => field.focus());
  expect(line()).toContain("border");
  expect(line()).not.toContain("border-2");

  act(() => field.blur());
  expect(line()).toBeUndefined();
  view.done();
});

it("Given the row has a mistake, when it is typed in, then its line is red", () => {
  const view = mount(
    <FieldRow
      icon="map"
      label="Address"
      value=""
      onChangeText={() => undefined}
      error="Required"
    />,
  );

  act(() => view.host.querySelector("input")?.focus());
  expect(view.host.querySelector("[data-class*=border-border-focus]")).toBeNull();
  expect(view.host.querySelector("[data-class*=border-status-danger]")).not.toBeNull();
  view.done();
});
