// @vitest-environment happy-dom
// B937, spec 2026-12-28-1400-servlex-look.
import { describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { Badge, Button, PictureCard } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

describe("@jovi/ui PictureCard", () => {
  it("Given a picture, words and a button, then the title is a heading and the picture is silent", () => {
    const view = mount(
      <PictureCard picture={<Badge>Picture</Badge>} title="Quiet." body="Add a job.">
        <Button>New job</Button>
      </PictureCard>,
    );

    expect(view.host.querySelector("h1,h2,[role=heading]")?.textContent).toBe("Quiet.");
    expect(readAloud(view.host)).not.toContain("Picture");
    expect(readAloud(view.host)).toContain("Add a job.");
    expect(readAloud(view.host)).toContain("New job");
    view.done();
  });
});
