// Spec: agent-os/specs/2026-12-14-2205-web-login (Log in page, phone code). Page logic of the
// phone step and the code step, over the AuthClient port with the fake.
import type { PhoneE164 } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { CODE, createFakeAuthClient } from "../../../test/auth.fake";
import { en } from "../../i18n/en";
import { askForCode, type CodeStep, enterCode, firstStep, resendWait } from "./log-in-steps";

const PHONE = "+15552140198" as PhoneE164;
const NOW = new Date("2026-12-14T10:00:00Z");

const codeStep = (over: Partial<CodeStep> = {}): CodeStep => ({
  step: "code",
  phone: PHONE,
  shownPhone: "+1 (555) 214-0198",
  sentAt: NOW,
  digits: "",
  error: null,
  ...over,
});

describe("log in steps", () => {
  it("Given no one signed in, when the log in page opens, then it starts on the phone step with no error", () => {
    expect(firstStep).toEqual({ step: "phone", error: null });
  });

  it("Given a valid US number, when the person asks for a code, then a 6-digit code is sent and the code step opens showing the formatted number", async () => {
    const auth = createFakeAuthClient();

    const next = await askForCode(auth, "(555) 214-0198", NOW);

    expect(auth.sentTo).toEqual([PHONE]);
    expect(next).toEqual(codeStep());
  });

  it("Given a number that is not a valid US number, when the person asks for a code, then an inline error shows and no code is sent", async () => {
    const auth = createFakeAuthClient();

    const results = await Promise.all(
      ["", "555", "(155) 214-0198", "+44 20 7946 0958"].map((typed) =>
        askForCode(auth, typed, NOW),
      ),
    );

    expect(results).toEqual(Array(4).fill({ step: "phone", error: "logIn.phone.invalid" }));
    expect(auth.sentTo).toEqual([]);
    expect(en["logIn.phone.invalid"]).toBeTruthy();
  });

  it("Given sending a code fails, when the person asks for one, then a retry message shows and the phone step stays open", async () => {
    const auth = createFakeAuthClient({ sendFails: true });

    const next = await askForCode(auth, "5552140198", NOW);

    expect(next).toEqual({ step: "phone", error: "logIn.phone.failed" });
    expect(en["logIn.phone.failed"]).toBeTruthy();
  });

  it("Given the code step, when the 6th digit is typed, then the web logs in without a button tap", async () => {
    const auth = createFakeAuthClient();

    const afterFive = await enterCode(auth, codeStep(), CODE.slice(0, 5));
    const signedInBefore = await auth.getSession();
    const afterSix = await enterCode(auth, codeStep({ digits: CODE.slice(0, 5) }), CODE);

    expect(afterFive).toEqual(codeStep({ digits: CODE.slice(0, 5) }));
    expect(signedInBefore).toBeNull();
    expect(afterSix).toEqual({ step: "signed_in" });
    expect(await auth.getSession()).not.toBeNull();
  });

  it("Given a wrong code, when it is sent, then the boxes show an error", async () => {
    const auth = createFakeAuthClient();

    const next = await enterCode(auth, codeStep(), "000000");

    expect(next).toEqual(codeStep({ digits: "", error: "logIn.code.wrong" }));
    expect(await auth.getSession()).toBeNull();
    expect(en["logIn.code.wrong"]).toBeTruthy();
  });

  it("Given a code sent less than 30 s ago, when the person looks at resend, then it shows the time left", () => {
    const at = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);

    const waits = [resendWait(codeStep(), at(6)), resendWait(codeStep(), at(30))];

    expect(waits).toEqual(["0:24", null]);
  });
});
