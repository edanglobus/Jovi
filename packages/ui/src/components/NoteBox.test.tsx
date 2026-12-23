// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-23-1434-phone-team-invites (B480): the message box. Looks: stories.spec.ts.
import { describe, expect, it, vi } from "vitest";
import { mount } from "../../testing/phone";
import { NoteBox } from "../index";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));

const MESSAGE = "Join our team on Servlex: your join link";

describe("@jovi/ui NoteBox", () => {
  it("Given a title and words, then the title comes first and the words follow", () => {
    const view = mount(<NoteBox title="Message, ready to send">{MESSAGE}</NoteBox>);

    const lines = [...view.host.querySelectorAll('[dir="auto"]')].map((line) => line.textContent);

    expect(lines).toEqual(["Message, ready to send", MESSAGE]);
    view.done();
  });
});
