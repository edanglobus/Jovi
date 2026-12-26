import { describe, expect, it } from "vitest";
import { pressButton } from ".";

const PAGE = `
  <form method="post" action="/other"><input name="stray" value="1"><button>Other</button></form>
  <form id="one" method="post" action="/check">
    <input type="hidden" name="kept" value="&quot;&gt;&lt;b&gt; &amp;amp;">
    <input name="amount" value="5">
    <input type="radio" name="how" value="cash" checked><input type="radio" name="how" value="card">
  </form>
  <button form="one"><svg><path d="M0"/></svg>See it</button>
  <button form="one" formaction="/change" name="change" value="1">Change</button>
  <form action="/get"><button>Look</button></form>`;

describe("pressButton", () => {
  it("Given a form, when its button is pressed, then what a browser would send comes back", () => {
    const { path, body } = pressButton(PAGE, "See it");

    expect(path).toBe("/check");
    expect([...body]).toEqual([
      ["kept", '"><b> &amp;'],
      ["amount", "5"],
      ["how", "cash"],
    ]);
  });

  it("Given typed values and a button with its own address and name, when it is pressed, then they are in what is sent", () => {
    const { path, body } = pressButton(PAGE, "Change", { amount: "7", how: "card" });

    expect(path).toBe("/change");
    expect(body.toString()).toMatch(/&amount=7&how=card&change=1$/);
  });

  it("Given what a person could not do, when it is tried, then it throws", () => {
    expect(() => pressButton(PAGE, "Close")).toThrow('no button "Close"');
    expect(() => pressButton(PAGE, "Look")).toThrow("does not post");
    expect(() => pressButton(PAGE, "See it", { how: "gold" })).toThrow("no field to fill for how");
    expect(() => pressButton(PAGE, "See it", { kept: "x" })).toThrow("no field to fill for kept");
  });
});
