// Spec: agent-os/specs/2026-12-14-2205-web-login (Owners only). The root guard's choice per page and path.
// Spec: agent-os/specs/2026-12-19-0905-web-create-account (Links, Setup page) for /create-account and set_up.
import { describe, expect, it } from "vitest";
import { CREATE_ACCOUNT_PATH, gateFor, isLightPage, LOG_IN_PATH } from "./auth-gate";

describe("gateFor", () => {
  it("Given a signed-out person, when they open any owner page, then they go to log in", () => {
    expect(gateFor("log_in", "/")).toBe("to_log_in");
    expect(gateFor("log_in", LOG_IN_PATH)).toBe("show");
  });

  it("Given a signed-in owner, when they open log in, then they go to the home page", () => {
    expect(gateFor("owner", LOG_IN_PATH)).toBe("to_home");
    expect(gateFor("owner", "/")).toBe("show");
  });

  it("Given a tech, when they open any page, then they see use the phone app", () => {
    expect(gateFor("use_phone_app", "/")).toBe("use_phone_app");
    expect(gateFor("use_phone_app", LOG_IN_PATH)).toBe("use_phone_app");
  });

  // B478, spec agent-os/specs/2026-12-22-2345-invite-channels (Join page)
  it("Given anyone, signed in or not, when they open an invite's join page, then it shows", () => {
    const pages = ["loading", "log_in", "owner", "set_up", "use_phone_app"] as const;

    expect(pages.map((page) => gateFor(page, "/join"))).toEqual(pages.map(() => "show"));
  });

  // B325, spec agent-os/specs/2026-12-23-0041-terms-privacy-pages (Permissions)
  it.each(["/terms", "/privacy"])(
    "Given anyone, signed in or not or still loading, when they open `%s`, then the page shows",
    (path) => {
      const pages = ["loading", "log_in", "owner", "set_up", "use_phone_app"] as const;

      expect(pages.map((page) => gateFor(page, path))).toEqual(pages.map(() => "show"));
    },
  );

  it("Given the tab's session is still being read, when a page opens, then nothing shows yet", () => {
    expect(gateFor("loading", "/")).toBe("wait");
  });

  it("Given no one signed in, when they open the create account path, then the create account page shows", () => {
    expect(gateFor("log_in", CREATE_ACCOUNT_PATH)).toBe("show");
  });

  it("Given someone signed in with a business, when they open the create account path, then they go to the web home", () => {
    expect(gateFor("owner", CREATE_ACCOUNT_PATH)).toBe("to_home");
  });

  it("Given a signed-in person whose token holds no business, when any web path opens, then the setup step 1 page shows and no owner page", () => {
    const paths = ["/", "/jobs", "/settings", LOG_IN_PATH, CREATE_ACCOUNT_PATH];

    const gates = paths.map((path) => gateFor("set_up", path));

    expect(gates).toEqual(paths.map(() => "set_up"));
  });
});

// Spec: agent-os/specs/2026-12-25-2235-backgrounds-dark-mode (Look, B672).
describe("isLightPage (B672)", () => {
  it("Given Dark, when log in or create account opens, then it is light", () => {
    const paths = [LOG_IN_PATH, CREATE_ACCOUNT_PATH];

    const isLight = paths.map((path) => [
      isLightPage("log_in", path),
      isLightPage("loading", path),
    ]);

    expect(isLight).toEqual(paths.map(() => [true, true]));
  });

  it.each(["/join", "/terms", "/privacy"])(
    "Given Dark, when `%s` opens, signed in or not or still loading, then it is light",
    (path) => {
      const pages = ["loading", "log_in", "owner", "set_up", "use_phone_app"] as const;

      const isLight = pages.map((page) => isLightPage(page, path));

      expect(isLight).toEqual(pages.map(() => true));
    },
  );

  it("Given no one signed in, when any page's address opens, then it is light: log in comes", () => {
    const paths = ["/", "/jobs", "/settings/appearance", "/no/such/page"];

    const isLight = paths.map((path) => isLightPage("log_in", path));

    expect(isLight).toEqual(paths.map(() => true));
  });

  it("Given Dark, when a page after log in opens (the app, setup, use the phone app), then it is not kept light, nor while the session is still being read", () => {
    const pages = [
      isLightPage("owner", "/"),
      isLightPage("owner", "/settings/appearance"),
      isLightPage("set_up", "/setup/business"),
      isLightPage("use_phone_app", "/"),
      isLightPage("loading", "/jobs"),
    ];

    expect(pages).toEqual(pages.map(() => false));
  });
});
