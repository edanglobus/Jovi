// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-22-2011-phone-primitives. Looks and sizes: visual/phone-primitives.spec.ts.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { mount, readAloud } from "../../testing/phone";
import { Avatar, NewGroups } from "../index";
import { Avatar as WebAvatar } from "../web";

vi.mock("../haptic", () => ({ haptic: vi.fn() }));
vi.mock("react-native", async (load) =>
  (await import("../../testing/phone")).keepPhoneProps(await load<object>()),
);

const TINT = /\bbg-(?:status-\w+-bg|bg-selected)\b/g;

/** What one Avatar shows: its letters and its tint class. */
function look(node: React.ReactElement) {
  const out = renderToStaticMarkup(node);
  return { letters: out.replace(/<[^>]+>/g, ""), tint: [...new Set(out.match(TINT))] };
}

describe("@jovi/ui Avatar", () => {
  it('Given <Avatar name="Dana Rosen">, then it shows "DR" and is read as "Dana Rosen" once', () => {
    const view = mount(<Avatar name="Dana Rosen" />);

    const read = readAloud(view.host);

    expect(view.host.textContent).toBe("DR");
    expect(read).toBe("Dana Rosen");
    view.done();
  });

  it("Given the same names, then the phone and the web Avatar show the same initials and the same tint", () => {
    const names = [
      "Dana Rosen",
      "Avi Cohen",
      "Maya Levi",
      "Tom Ben",
      "Noa Katz",
      "Eli Mor",
      "dana",
      "  Dana   Lee Rosen ",
      "דנה רוזן",
      "Émile Zola",
      "😀 Smile",
    ];

    const phone = names.map((name) => look(<Avatar name={name} />));
    const web = names.map((name) => look(<WebAvatar name={name} />));

    expect(new Set(web.map(({ tint }) => tint[0])).size, "names with every tint").toBe(4);
    expect(phone).toEqual(web);
  });

  it("Given a page of the Servlex look, then everyone is gray: color is for the steps", () => {
    const names = ["Dana Rosen", "Avi Cohen", "Maya Levi", "Tom Ben"];
    const tints = names.map(
      (name) =>
        look(
          <NewGroups>
            <Avatar name={name} />
          </NewGroups>,
        ).tint,
    );

    expect(new Set(tints.flat())).toEqual(new Set(["bg-bg-selected"]));
  });
});
