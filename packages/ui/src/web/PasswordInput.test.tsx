// @vitest-environment happy-dom
// B449, spec 2026-12-22-2330-log-in-v4: a password field with Show and Hide.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PasswordInput } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const input = () => host.querySelector("input") as HTMLInputElement;
const toggle = () => host.querySelector("button") as HTMLButtonElement;

describe("@jovi/ui/web PasswordInput", () => {
  it("Given PasswordInput, when Show is pressed, then the text shows, the button says Hide, and the field keeps its value; pressed again, it hides", () => {
    act(() =>
      root.render(
        <PasswordInput label="Password" showLabel="Show" hideLabel="Hide" defaultValue="secret" />,
      ),
    );
    expect(input().type).toBe("password");
    expect(toggle().textContent).toBe("Show");
    const about = document.getElementById(toggle().getAttribute("aria-describedby") ?? "");
    expect(about?.textContent).toBe("Password");

    act(() => toggle().click());
    expect(input().type).toBe("text");
    expect(input().value).toBe("secret");
    expect(toggle().textContent).toBe("Hide");
    expect(toggle().getAttribute("aria-controls")).toBe(input().id);

    act(() => toggle().click());
    expect(input().type).toBe("password");
  });

  it("Given Show in a form, when it is pressed, then the form is not sent", () => {
    const send = vi.fn((event: Event) => event.preventDefault());
    act(() =>
      root.render(
        <form onSubmit={(event) => send(event.nativeEvent)}>
          <PasswordInput label="Password" showLabel="Show" hideLabel="Hide" />
        </form>,
      ),
    );

    act(() => toggle().click());

    expect(send).not.toHaveBeenCalled();
  });

  it("Given the password is shown, when its form is sent, then the field hides again", () => {
    act(() =>
      root.render(
        <form onSubmit={(event) => event.preventDefault()}>
          <PasswordInput label="Password" showLabel="Show" hideLabel="Hide" />
        </form>,
      ),
    );
    act(() => toggle().click());

    act(() => host.querySelector("form")?.requestSubmit());

    expect(input().type).toBe("password");
  });
});
