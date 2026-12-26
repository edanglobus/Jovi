// Spec: agent-os/specs/2026-12-26-1745-app-speed, "Fewer trips to the database"
import { describe, expect, it } from "vitest";
import { createParamTypes } from "./param-types";

const TEXT = 25;

/** A driver that keeps what was sent and answers with the types of the params. */
function fakeDriver() {
  const sent: { text: string; params: readonly unknown[] }[] = [];
  let failure: Error | null = null;
  return {
    sent,
    failNext: (error: Error) => {
      failure = error;
    },
    send: async (text: string, params: readonly unknown[]) => {
      sent.push({ text, params });
      const error = failure;
      failure = null;
      if (error) throw error;
      return Object.assign([], { statement: { types: params.map(() => TEXT) } }) as never;
    },
  };
}

const typed = (value: unknown, type: number) => ({ value, type });

describe("param types", () => {
  it("Given a SQL text that ran before, when it runs again, then its params go with their types", async () => {
    const driver = fakeDriver();
    const types = createParamTypes(typed);

    await types.run(driver.send, "select $1", ["a"]);
    await types.run(driver.send, "select $1", ["b"]);

    expect(driver.sent.map(({ params }) => params)).toEqual([["a"], [{ value: "b", type: TEXT }]]);
  });

  it("Given a query with known types that fails, when it runs again, then the database is asked for the types again", async () => {
    const driver = fakeDriver();
    const types = createParamTypes(typed);
    const changed = new Error("operator does not exist: uuid = text");
    await types.run(driver.send, "select $1", ["a"]);

    driver.failNext(changed);
    await expect(types.run(driver.send, "select $1", ["b"])).rejects.toBe(changed);
    await types.run(driver.send, "select $1", ["c"]);

    expect(driver.sent.at(-1)?.params).toEqual(["c"]);
  });

  it("Given a query with no params, when it runs twice, then it is sent as it is", async () => {
    const driver = fakeDriver();
    const types = createParamTypes(typed);

    await types.run(driver.send, "select 1", []);
    await types.run(driver.send, "select 1", []);

    expect(driver.sent.map(({ params }) => params)).toEqual([[], []]);
  });

  it("Given as many texts as it may hold, when a new one runs, then the new one is not kept", async () => {
    const driver = fakeDriver();
    const types = createParamTypes(typed, 1);

    for (const text of ["select $1", "select $1, 2", "select $1, 2"])
      await types.run(driver.send, text, ["a"]);

    expect(driver.sent.at(-1)?.params).toEqual(["a"]);
  });
});
