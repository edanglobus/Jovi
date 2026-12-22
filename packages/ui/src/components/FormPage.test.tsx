// @vitest-environment happy-dom
// B450, spec 2026-12-22-2330-log-in-v4.
import { describe, expect, it, vi } from "vitest";
import { mount, press } from "../../testing/phone";
import { Badge, FormPage, Logo } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const FIELDS = "Fields";

describe("@jovi/ui FormPage", () => {
  it("Given FormPage, then the title is its one heading, and Back is a named button", () => {
    const onBack = vi.fn();
    const view = mount(
      <FormPage
        logo={<Logo label="Servlex" mark={{ uri: "data:," }} />}
        title="Welcome back"
        subtitle="Log in."
        onBack={onBack}
        backLabel="Back"
      >
        <Badge>{FIELDS}</Badge>
      </FormPage>,
    );

    const headings = view.host.querySelectorAll('h1, h2, [role="heading"]');
    press(view.one("button"));

    expect([...headings].map((each) => each.textContent)).toEqual(["Welcome back"]);
    expect(view.one("button").getAttribute("aria-label")).toBe("Back");
    expect(view.host.textContent).toContain(FIELDS);
    expect(onBack).toHaveBeenCalledTimes(1);
    view.done();
  });
});
