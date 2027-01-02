// @vitest-environment happy-dom
// Spec: agent-os/specs/2027-01-02-0000-iphone-test-notes (B1003): the blue card's color fills it after it grows.
import { act } from "react";
import type { LayoutChangeEvent } from "react-native";
import { expect, it } from "vitest";
import { mount } from "../testing/phone";
import { useBoxKey } from "./use-box-key";

const size = (height: number) =>
  ({ nativeEvent: { layout: { x: 0, y: 0, width: 360, height } } }) as LayoutChangeEvent;

const seen: { box?: ReturnType<typeof useBoxKey> } = {};
function Box() {
  seen.box = useBoxKey();
  return null;
}

it("Given a box that grows or shrinks back, then its key is new each time; its first size keeps the key", () => {
  const view = mount(<Box />);
  const keyAt = (height: number) => {
    act(() => seen.box?.onLayout(size(height)));
    return seen.box?.key;
  };

  const keys = [keyAt(76), keyAt(76), keyAt(110), keyAt(76)];

  expect(keys).toEqual(["", "", "360x110", "360x76"]);
  view.done();
});
