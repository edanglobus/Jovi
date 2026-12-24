// Spec: agent-os/specs/2026-12-24-0430-clean-text-left (B571), "What the apps send": the shared steps.
import { describe, expect, it } from "vitest";
import {
  checkPricedForm,
  checkSignUpForm,
  createEstimate,
  createFeedbackSteps,
  feedbackLimits,
  type PricedForm,
  sendFeedback,
  signUp,
  signUpDetails,
} from "./index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const form = (text: string, note = "", price = "5"): PricedForm => ({
  lines: [{ text, quantity: "1", price }],
  taxPercent: "",
  note,
});

const account = (name: string) => ({
  name,
  email: "sam@example.com",
  phone: "",
  password: "blue-van-keys-42",
});

/** What one Send of the feedback form puts on the wire. */
async function sent(text: string, device: string) {
  const bodies: unknown[] = [];
  const steps = createFeedbackSteps({
    api: {
      call: (async (_route: unknown, input: { body: unknown }) => {
        bodies.push(input.body);
        return { ok: true, value: {} };
      }) as never,
    },
    screen: "me/help",
    appVersion: "1.0.0",
    device,
    newKey: () => "key",
  });
  steps.setText(text);
  await steps.send(BUSINESS);
  return bodies[0];
}

describe("what the shared steps send (B571)", () => {
  it("Given a saved estimate or invoice with a tab or half an emoji in a line or the note, when its form is saved, then the body is clean and the contract accepts it", () => {
    const saved = form("Dead\tbolt \ud83d", "Gate\t42\r\nThanks \ud83d");

    const checked = checkPricedForm(saved);

    expect(checked).toMatchObject({
      ok: true,
      body: { lines: [{ text: expect.stringMatching(/^Dead bolt$/) }], note: "Gate\t42\nThanks" },
    });
    const body = checked.ok ? checked.body : {};
    expect(createEstimate.body.safeParse({ businessId: BUSINESS, ...body }).success).toBe(true);
  });

  it("Given a priced line of control characters only, when the form is checked, then it is dropped; with a price it says the text is missing", () => {
    const empty = { lines: [{ text: "\u0007\u0001", quantity: "", price: "" }] };

    const dropped = checkPricedForm({ ...form(""), ...empty });
    const priced = checkPricedForm(form("\u0007\u0001"));

    expect(dropped).toMatchObject({ ok: true, body: { lines: [] } });
    expect(priced).toEqual({ ok: false, problems: { "lines.0.text": "missing" } });
  });

  it("Given a feedback text or device with half an emoji, also where the device is cut, when it is sent, then the contract accepts it", async () => {
    const cut = `${"d".repeat(feedbackLimits.deviceMaxChars - 1)}😀`;

    const bodies = [await sent("Broken \ud83d button", "Phone \ude00 X"), await sent("Hi", cut)];

    const accepted = bodies.map((body) => sendFeedback.body.safeParse(body).success);
    expect(accepted).toEqual([true, true]);
    expect(JSON.stringify(bodies)).not.toMatch(/\\ud[89a-f]/i);
  });

  it("Given a business, invite or sign up name with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts", () => {
    const details = signUpDetails(account(" Sam\tLee \ud83d"));

    expect(details.name).toBe("Sam Lee");
    const body = { email: details.email, code: "123456", password: details.password };
    expect(signUp.body.safeParse({ ...body, name: details.name }).success).toBe(true);
  });

  it("Given such a name of control characters only, when the form is checked, then it says the name is missing", () => {
    const problems = checkSignUpForm(account("\u0007\u0001"));

    expect(problems).toEqual({ name: "required" });
  });
});
