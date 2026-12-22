import { describe, expect, it } from "vitest";
import { errorTextWithoutId } from ".";

const ID = "0193b6a0-7c00-4000-8000-000000009500";
const answer = (error: object, more: object = {}) =>
  new Response(JSON.stringify({ error: { code: "not_found", message: "No", ...error }, ...more }));

describe("errorTextWithoutId", () => {
  it("Given an answer whose request id holds a refused number, when its text is read, then the number is not in it", async () => {
    const text = await errorTextWithoutId(answer({ requestId: ID }), ID);

    expect(JSON.parse(text)).toEqual({ error: { code: "not_found", message: "No" } });
  });

  it("Given a value in any other field, when the text is read, then it is still there", async () => {
    const leaky = answer({ requestId: ID, details: { price: 9500 } }, { number: 1852 });

    const text = await errorTextWithoutId(leaky, ID);

    expect(text).toContain("9500");
    expect(text).toContain("1852");
  });

  it("Given a request id that is not exactly the one sent, when the text is read, then it throws", async () => {
    await expect(errorTextWithoutId(answer({ requestId: `${ID} 1852` }), ID)).rejects.toThrow(
      "wanted request id",
    );
    await expect(errorTextWithoutId(answer({}), ID)).rejects.toThrow("wanted request id");
  });
});
