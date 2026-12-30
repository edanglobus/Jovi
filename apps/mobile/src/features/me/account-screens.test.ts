// Spec: agent-os/specs/2026-12-24-0642-phone-last-screens-v4 (B354), "Account" and "Permissions": Account, its
// edit pages, the code page and Delete account, on the real routes.
import type { AccountDeletion } from "@jovi/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bad,
  fakeRoutes,
  good,
  held,
  leave,
  never,
  open,
  type Page,
  seen,
  settle,
  signInAs,
  start,
} from "../../../test/screen.fake";
import ChangeEmailRoute from "../../app/change-email";
import CodeRoute from "../../app/change-email-code";
import ChangePasswordRoute from "../../app/change-password";
import ChangeUsernameRoute from "../../app/change-username";
import DeleteRoute from "../../app/delete-account";
import AccountRoute from "../../app/login-security";
import { setUnsentSource } from "../shell";

vi.mock("react", async () => (await import("../../../test/screen.fake")).react());
vi.mock("react-native", async () => (await import("../../../test/screen.fake")).reactNative());
vi.mock("react-native-safe-area-context", async () =>
  (await import("../../../test/screen.fake")).safeArea(),
);
vi.mock("@tanstack/react-query", async () =>
  (await import("../../../test/screen.fake")).reactQuery(),
);
vi.mock("@jovi/ui", async () => (await import("../../../test/screen.fake")).ui());
vi.mock("expo-secure-store", async () =>
  (await import("../../../test/screen.fake")).expoSecureStore(),
);
vi.mock("expo-router", async () => (await import("../../../test/screen.fake")).expoRouter());
vi.mock("expo-linking", async () => (await import("../../../test/screen.fake")).expoLinking());
vi.mock("expo-crypto", async () => (await import("../../../test/screen.fake")).expoCrypto());
vi.mock("expo-file-system", async () =>
  (await import("../../../test/screen.fake")).expoFileSystem(),
);
vi.mock("expo-sharing", async () => (await import("../../../test/screen.fake")).expoSharing());
vi.mock("expo-status-bar", () => ({ StatusBar: "StatusBar" }));
vi.mock("../auth", async () => (await import("../../../test/screen.fake")).auth());
vi.mock("../brand", () => ({ AppLogo: "AppLogo", Mascot: "Mascot" }));

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";
const TOM = "0193b6a0-7c00-7000-8000-0000000000d2";
const LOGIN = { email: "dani@example.com", username: "dani.levi" };
const PASSWORD = "old-van-keys-42";
const NEW_PASSWORD = "red-truck-locks-77";
const NEW_EMAIL = "dani.new@example.com";
const DELETION: AccountDeletion = {
  canDelete: true,
  businesses: [{ businessId: A, name: "Bright Home", closes: false, balances: [], startedJobs: 0 }],
};
const NOTHING = { moves: 0, closes: 0, photos: 0 };

let api: ReturnType<typeof fakeRoutes>;

beforeEach(async () => {
  await start("2026-12-24T15:00:00.000Z");
  // A sign out drops an email change left from the test before.
  signInAs(null);
  signInAs(DANI);
  seen.businesses = { [A]: ["job.accept", "export.run"] };
  setUnsentSource({
    read: async () => NOTHING,
    drop: async () => undefined,
    tidy: async () => undefined,
    readAll: async () => ({ waiting: NOTHING, refused: NOTHING, broken: false }),
  });
  api = fakeRoutes({
    getMyLogin: () => good(LOGIN),
    listMyBusinesses: () => good({ businesses: [{ id: A, name: "Bright Home" }] }),
    changePassword: () => good(undefined),
    setUsername: () => good({ ...LOGIN, username: "dani.fixes" }),
    requestEmailChange: () => good({ resendAfterSeconds: 45, expiresInSeconds: 600 }),
    confirmEmailChange: () => good({ ...LOGIN, email: NEW_EMAIL }),
    getAccountDeletion: () => good(DELETION),
    requestAccountDeletionCode: () => good({ resendAfterSeconds: 30, expiresInSeconds: 600 }),
    deleteMyAccount: () => bad("code_invalid", 422),
  });
});
afterEach(async () => {
  await leave();
  vi.useRealTimers();
});

/** Change email sent, so the code page has a change in memory. */
async function openCode(): Promise<Page> {
  const email = await open(ChangeEmailRoute);
  await email.type("New email", NEW_EMAIL);
  await email.type("Password", PASSWORD);
  await email.press("Send code");
  return open(CodeRoute);
}

const EDITS = [
  {
    name: "Change password",
    page: () => open(ChangePasswordRoute),
    words: ["Change password", "Type your current password, then a new one.", "Save password"],
    fields: ["Current password", "New password"],
  },
  {
    name: "Change username",
    page: () => open(ChangeUsernameRoute),
    words: ["Change username", "You can log in with your username or your email.", "Save username"],
    fields: ["Username", "Password"],
  },
  {
    name: "Change email",
    page: () => open(ChangeEmailRoute),
    words: [
      "Change email",
      "We send a code to the new email. Your old email works until you type the code.",
      "Send code",
    ],
    fields: ["New email", "Password"],
  },
  {
    name: "Enter the code",
    page: openCode,
    words: ["Enter the code", "Edit", "Confirm email"],
    fields: [],
  },
];

describe("Account", () => {
  it('Given Account, then Username, Email and Password are buttons read aloud with their value, a missing username says "Not set", and the password only "Set"', async () => {
    api.routes.getMyLogin = () => good({ ...LOGIN, username: null });

    const account = await open(AccountRoute);

    const rows = ["Username", "Email", "Password"].map((title) => account.row(title));
    expect(rows.map((row) => [row?.title, row?.value])).toEqual([
      ["Username", "Not set"],
      ["Email", "dani@example.com"],
      ["Password", "Set"],
    ]);
    expect(rows.map((row) => typeof row?.onPress)).toEqual(["function", "function", "function"]);
  });

  it.each([
    ["service_unavailable", "No connection. Your login shows when you're back online."],
    ["internal_error", "We couldn't load your login."],
  ])(
    "Given the login can't be read, then the page says so with Try again, which asks again; given no connection, then it says that (%s)",
    async (code, words) => {
      api.routes.getMyLogin = () => bad(code);
      const account = await open(AccountRoute);
      const failed = account.words();
      const before = api.asked("getMyLogin").length;
      const oldKit = account.oldKit();

      api.routes.getMyLogin = () => good(LOGIN);
      await account.press("Try again");

      expect(failed).toContain(words);
      expect(api.asked("getMyLogin")).toHaveLength(before + 1);
      expect(account.words()).toContain("dani@example.com");
      expect(oldKit).toEqual([]);
    },
  );

  it("Given Account, then Download my data and Delete my account are below, each with its hint, and Delete opens the delete page", async () => {
    const account = await open(AccountRoute);

    const titles = account.rows().map((row) => row.title);
    await account.press("Delete my account");

    expect(titles).toEqual([
      "Username",
      "Email",
      "Password",
      "Download my data",
      "Delete my account",
    ]);
    expect(account.words()).toContain("Your data");
    expect(account.row("Download my data")?.line).toBe(
      "Excel file with your jobs, customers and money",
    );
    expect(account.row("Delete my account")?.line).toBe("Removes your login and personal details");
    expect(seen.router.push.mock.calls).toEqual([["/delete-account"]]);
  });

  it("Given a file on its way, then Download can't be pressed again; given it failed, then its line and Try again show", async () => {
    const file = held();
    api.routes.exportJobs = file.route;
    const account = await open(AccountRoute);

    await account.press("Download my data");
    const busy = account.row("Download my data")?.disabled;
    await account.press("Download my data");
    const sent = api.asked("exportJobs").length;
    file.answer(bad("service_unavailable"));
    await settle();

    expect(busy).toBe(true);
    expect(sent).toBe(1);
    expect(account.row("Download my data")?.disabled).toBeFalsy();
    expect(account.words()).toContain(
      "We couldn't make your file. Check your connection and try again.",
    );
    await account.press("Try again");
    expect(api.asked("exportJobs")).toHaveLength(2);
  });

  it.each(EDITS)(
    'Given each edit page, then "‹ Account" goes back, and its title, fields and button have the same words as before ($name)',
    async ({ page, words, fields }) => {
      const edit = await page();

      await edit.press("Account");

      expect(seen.router.back).toHaveBeenCalledTimes(1);
      for (const word of words) expect(edit.words()).toContain(word);
      expect(fields.filter((label) => edit.field(label) === undefined)).toEqual([]);
      expect(edit.oldKit()).toEqual([]);
    },
  );

  it("Given an empty or refused field, when Save is pressed, then its line shows under that field and what was typed stays as before", async () => {
    api.routes.setUsername = () => bad("username_taken");
    const edit = await open(ChangeUsernameRoute);

    await edit.type("Username", "dani.fixes");
    await edit.press("Save username");
    const empty = edit.field("Password")?.error;
    const kept = edit.field("Username")?.value;
    await edit.type("Password", PASSWORD);
    await edit.press("Save username");

    expect(empty).toBe("Fill this in.");
    expect(kept).toBe("dani.fixes");
    expect(edit.field("Username")).toMatchObject({
      value: "dani.fixes",
      error: "This username is taken",
    });
    expect(edit.field("Password")?.value).toBe(PASSWORD);
    expect(edit.field("Password")?.error).toBeFalsy();
  });

  it("Given a save on its way, when Save is pressed again, then only one call is sent", async () => {
    api.routes.changePassword = never;
    const edit = await open(ChangePasswordRoute);
    await edit.type("Current password", PASSWORD);
    await edit.type("New password", NEW_PASSWORD);

    await edit.press("Save password");
    await edit.press("Save password");

    expect(api.asked("changePassword")).toEqual([
      { body: { currentPassword: PASSWORD, newPassword: NEW_PASSWORD } },
    ]);
    expect(edit.parts("Button").map(({ loading }) => loading)).toEqual([true]);
  });

  // `PasswordInput` itself hides, shows and hides again (packages/ui): the pages must tell it when.
  it("Given a password field, then it is hidden, Show shows it, and it hides again once sent", async () => {
    Object.assign(api.routes, {
      changePassword: never,
      setUsername: never,
      requestEmailChange: never,
    });
    const edit = await open(ChangePasswordRoute);
    await edit.type("Current password", PASSWORD);
    await edit.type("New password", NEW_PASSWORD);

    const typing = edit.parts("PasswordInput");
    await edit.press("Save password");

    expect(typing).toHaveLength(2);
    for (const field of typing) {
      expect(field).toMatchObject({ showLabel: "Show", hideLabel: "Hide" });
      expect(field.sending).toBeFalsy();
    }
    expect(edit.parts("PasswordInput").map(({ sending }) => sending)).toEqual([true, true]);
    for (const [route, label, value, save] of [
      [ChangeUsernameRoute, "Username", "dani.fixes", "Save username"],
      [ChangeEmailRoute, "New email", NEW_EMAIL, "Send code"],
    ] as const) {
      await leave();
      const page = await open(route);
      await page.type(label, value);
      await page.type("Password", PASSWORD);
      const before = page.parts("PasswordInput");
      await page.press(save);

      expect(before).toHaveLength(1);
      expect(before[0]).toMatchObject({ showLabel: "Show", hideLabel: "Hide" });
      expect(before[0]?.sending).toBeFalsy();
      expect(page.parts("PasswordInput").map(({ sending }) => sending)).toEqual([true]);
    }
  });

  it("Given the code page with no change in memory, then Change email opens; given a wrong code, then its line shows; given the wait is over, then a new code can be asked", async () => {
    const nothing = await open(CodeRoute);
    expect(nothing.redirect()).toBe("/change-email");
    await leave();
    api.routes.confirmEmailChange = () => bad("code_invalid");
    const code = await openCode();

    const early = code.canPress("Send a new code");
    await code.typeCode("111111");
    await code.press("Confirm email");
    const wrong = code.words();
    await settle(46_000);
    await code.press("Send a new code");

    expect(early).toBe(false);
    expect(wrong).toContain("That code didn't work. Ask for a new one.");
    expect(code.parts("CodeBoxes")[0]?.accessibilityLabel).toBe("6-digit code");
    expect(api.asked("requestEmailChange")).toHaveLength(2);
    expect(code.oldKit()).toEqual([]);
  });

  it("Given Delete account, then its steps, words and buttons are as before", async () => {
    await open(AccountRoute);
    const page = await open(DeleteRoute);

    const first = page.words();
    await page.press("Delete my account");
    const tooEarly = api.asked("requestAccountDeletionCode").length;
    await page.type("Type DELETE to confirm", "delete");
    await page.press("Delete my account");
    const second = page.words();
    await page.typeCode("111111");
    await page.press("Delete my account");

    for (const word of [
      "Delete your account?",
      "Your money lines stay with the business as “Removed person”.",
      "$0.00 open in Bright Home",
      "You can download your data before you go.",
      "Next, we email you a code to make sure it's you.",
      "Cancel",
    ]) {
      expect(first).toContain(word);
    }
    expect(tooEarly).toBe(0);
    expect(second).toContain("Enter the code");
    expect(second.join(" ")).toContain("Sent to dani@example.com.");
    expect(api.asked("deleteMyAccount")).toEqual([{ body: { code: "111111" } }]);
    expect(page.words()).toContain("That code didn't work. Ask for a new one.");
    await page.press("Cancel");
    expect(seen.router.back).toHaveBeenCalledTimes(1);
  });
});

describe("Permissions", () => {
  it("Given another person signs in on the same phone, then nothing of the last one shows on Account, Notifications or My schedule (Account)", async () => {
    await open(AccountRoute);
    await openCode();
    await leave();
    signInAs(null);
    signInAs(TOM);
    api.routes.getMyLogin = never;

    const pages = [
      await open(AccountRoute),
      await open(ChangeUsernameRoute),
      await open(ChangeEmailRoute),
      await open(CodeRoute),
    ];

    for (const page of pages) {
      const shown = JSON.stringify([page.words(), page.parts("Input"), page.parts("TextField")]);
      expect(shown).not.toMatch(/dani/i);
      expect(
        page
          .parts("PasswordInput")
          .map(({ value }) => value)
          .join(""),
      ).toBe("");
    }
    expect(pages[3]?.redirect()).toBe("/change-email");
  });
});
