// Helpers for the phone components' tests (outside src: they are not shipped). They render through react-native-web in happy-dom.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

type AnyProps = Record<string, unknown>;

/**
 * react-native-web drops `className` and `accessibilityHint`, and hides `numberOfLines` in a style. This keeps
 * them as `data-class`, `data-hint` and `data-lines`, so a test can see what the phone gets. For `vi.mock("react-native", ...)`.
 */
export function keepPhoneProps<T extends object>(reactNative: T): T {
  const real = reactNative as Record<string, React.ElementType>;
  const keep = (name: string) => (props: AnyProps) =>
    createElement(real[name] as React.ElementType, {
      ...props,
      dataSet: {
        class: props.className,
        hint: props.accessibilityHint,
        lines: props.numberOfLines,
      },
    });
  return {
    ...reactNative,
    View: keep("View"),
    Text: keep("Text"),
    TextInput: keep("TextInput"),
    Pressable: keep("Pressable"),
  };
}

export function mount(node: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const show = (next: React.ReactElement) => act(() => root.render(next));
  show(node);
  return {
    host,
    show,
    all: (role: string) => [...host.querySelectorAll<HTMLElement>(`[role="${role}"]`)],
    one: (role: string) => {
      const found = host.querySelectorAll<HTMLElement>(`[role="${role}"]`);
      if (found.length !== 1) throw new Error(`${found.length} elements with role ${role}`);
      return found[0] as HTMLElement;
    },
    done: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

/** The deepest element that shows exactly this text. */
export function textElement(host: HTMLElement, text: string): HTMLElement {
  const found = [...host.querySelectorAll<HTMLElement>("*")].filter(
    (element) => element.textContent === text,
  );
  const deepest = found.at(-1);
  if (!deepest) throw new Error(`No element shows "${text}"`);
  return deepest;
}

export function press(element: HTMLElement): void {
  act(() => element.click());
}

/** The finger goes down and stays; the answer lifts it. `press` alone never shows the pressed look. */
export async function hold(element: HTMLElement): Promise<() => Promise<void>> {
  const send = (type: string) =>
    act(async () => {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }));
      // react-native-web waits 50 ms before it says a press began.
      await new Promise((done) => setTimeout(done, 60));
    });
  await send("mousedown");
  return () => send("mouseup");
}

/** What a screen reader says for this element: labels win, hidden parts are silent. */
export function readAloud(node: Node): string {
  if (node.nodeType === node.TEXT_NODE) return node.textContent ?? "";
  const element = node as HTMLElement;
  if (element.getAttribute("aria-hidden") === "true") return "";
  const label = element.getAttribute("aria-label");
  if (label) return label;
  return [...element.childNodes].map(readAloud).filter(Boolean).join(" ");
}
