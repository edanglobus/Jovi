// @vitest-environment happy-dom
// Spec: agent-os/specs/2027-01-02-0100-steady-forms (B1001). How the keyboard itself moves needs a real iPhone.
import { act, createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { Badge, FormScroll, PlainInput, SheetPage } from "../index";
import { scrollToField } from "../use-steady-form";

const phone = vi.hoisted(() => ({
  scroll: {} as Record<string, (...args: never[]) => void> & { automatic?: boolean },
  scrollTo: vi.fn(),
  lifts: [] as number[],
  field: null as { top: number; height: number } | null,
  on: new Map<string, (event: object) => void>(),
  input: {} as Record<string, unknown>,
}));

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) => {
  const real = await load<typeof import("react-native")>();
  return {
    ...real,
    Platform: { ...real.Platform, OS: "ios" },
    Dimensions: { get: () => ({ width: 390, height: 844 }) },
    Keyboard: {
      addListener: (name: string, run: (event: object) => void) => {
        phone.on.set(name, run);
        return { remove: () => phone.on.delete(name) };
      },
    },
    Animated: {
      ...real.Animated,
      timing: (_: unknown, { toValue }: { toValue: number }) => ({
        start: () => phone.lifts.push(toValue),
      }),
    },
    TextInput: Object.assign(
      (props: Record<string, unknown>) => {
        phone.input = props;
        return createElement("input");
      },
      {
        State: {
          currentlyFocusedInput: () =>
            phone.field && {
              measureLayout: (_: unknown, done: (...at: number[]) => void) =>
                done(0, phone.field?.top ?? 0, 300, phone.field?.height ?? 0),
            },
        },
      },
    ),
    ScrollView: ({ ref, children, ...props }: Record<string, unknown>) => {
      phone.scroll = props as never;
      if (ref) (ref as { current: unknown }).current = { scrollTo: phone.scrollTo };
      return createElement("div", { "data-scroll": "" }, children as never);
    },
  };
});

const HOME_BAR = 34;
const KEYBOARD_TOP = 508;
/** 844 - 508, without the home bar. */
const COVERED = 302;

const open = () =>
  act(() =>
    phone.on.get("keyboardWillShow")?.({
      duration: 250,
      endCoordinates: { screenY: KEYBOARD_TOP, height: 336 },
    }),
  );
const close = () => act(() => phone.on.get("keyboardWillHide")?.({ duration: 250 }));
const sized = (content: number, height = 600) =>
  act(() => {
    phone.scroll.onLayout?.({ nativeEvent: { layout: { height } } } as never);
    phone.scroll.onContentSizeChange?.(390 as never, content as never);
  });
const scrolledTo = (y: number) =>
  act(() => phone.scroll.onScroll?.({ nativeEvent: { contentOffset: { y } } } as never));

const form = (footer?: string) => (
  <FormScroll bottomInset={HOME_BAR} footer={footer ? <Badge>{footer}</Badge> : undefined}>
    <PlainInput />
  </FormScroll>
);
/** The empty room at the end of what scrolls. */
const room = (host: HTMLElement) =>
  host.querySelector<HTMLElement>("[data-scroll] > :last-child")?.style.height;

beforeEach(() => {
  vi.useFakeTimers();
  phone.scrollTo.mockClear();
  phone.lifts = [];
  phone.field = null;
});
afterEach(() => void vi.useRealTimers());

describe("@jovi/ui FormScroll", () => {
  it("Given a button, when the keyboard opens and closes, then the button goes over it and back, with room under the form", () => {
    const view = mount(form("Save"));
    sized(900);

    open();
    const whileOpen = room(view.host);
    close();

    expect(phone.lifts.map(Math.abs)).toEqual([COVERED, 0]);
    expect([whileOpen, room(view.host)]).toEqual([`${COVERED}px`, "0px"]);
    view.done();
  });

  it("Given a field behind the button, when the keyboard opens, then the page scrolls to it; given it is in sight, then nothing moves", () => {
    const view = mount(form("Save"));
    sized(900);
    phone.field = { top: 100, height: 48 };
    open();
    sized(900 + COVERED);
    const inSight = phone.scrollTo.mock.calls.length;

    phone.field = { top: 500, height: 48 };
    act(() => (phone.input.onFocus as (event: object) => void)({}));

    expect(inSight).toBe(0);
    expect(phone.scrollTo.mock.calls).toEqual([
      [{ y: 500 + 48 + 24 - (600 - COVERED), animated: true }],
    ]);
    view.done();
  });

  it("Given the page stands in the room of the keyboard, when it closes, then it first scrolls back and then the room goes", () => {
    const view = mount(form("Save"));
    sized(900);
    open();
    sized(900 + COVERED);
    scrolledTo(500);

    close();
    const before = room(view.host);
    act(() => void vi.runAllTimers());

    expect(phone.scrollTo.mock.calls).toEqual([[{ y: 300, animated: true }]]);
    expect([before, room(view.host)]).toEqual([`${COVERED}px`, "0px"]);
    view.done();
  });

  it("Given the keyboard is up, when the button comes, then it goes over the keyboard, the field is in sight and not built again", () => {
    const sheet = (footer?: string) => (
      <SheetPage
        title="New job"
        bottomInset={HOME_BAR}
        {...(footer && { footer: <Badge>{footer}</Badge> })}
      >
        <PlainInput />
      </SheetPage>
    );
    const view = mount(sheet());
    const field = view.host.querySelector("input");
    sized(900);
    open();
    const alone = room(view.host);
    sized(900 + 336);
    phone.field = { top: 500, height: 48 };

    view.show(sheet("Send job"));

    sized(900 + COVERED);

    expect([alone, room(view.host)]).toEqual(["336px", `${COVERED}px`]);
    expect(phone.lifts.at(-1)).toBe(-COVERED);
    expect(phone.scrollTo).toHaveBeenCalled();
    expect(view.host.querySelector("input")).toBe(field);
    view.done();
  });

  it("Given a field above the page, then it scrolls up to its label", () => {
    expect(scrollToField({ top: 100, bottom: 148 }, { offset: 300, height: 298 })).toBe(60);
    expect(scrollToField({ top: 10, bottom: 58 }, { offset: 300, height: 298 })).toBe(0);
  });
});

describe("@jovi/ui PlainInput", () => {
  const styleOf = () => Object.assign({}, ...[phone.input.style].flat(3));

  it("Given a field, then it says its own spacing and alignment, so nothing of another field stays on it", () => {
    const view = mount(<PlainInput style={{ fontSize: 16, lineHeight: 62 }} />);

    expect(styleOf()).toEqual({ letterSpacing: 0, textAlign: "auto", fontSize: 16 });
    view.show(<PlainInput multiline style={{ lineHeight: 24 }} />);
    expect(styleOf()).toMatchObject({ letterSpacing: 0, lineHeight: 24 });
    view.done();
  });
});
