import { describe, expect, it, vi } from "vitest";
import { start } from "./start";

const calls = () => ({ renderApp: vi.fn(), renderError: vi.fn(), log: vi.fn() });

describe("start", () => {
  it("Given config loads, when the web starts, then the app renders and the can't start page does not", async () => {
    const spy = calls();
    await start({ load: async () => ({ EXPO_PUBLIC_APP_ENV: "local" }), ...spy });
    expect(spy.renderApp).toHaveBeenCalledTimes(1);
    expect(spy.renderError).not.toHaveBeenCalled();
  });

  it("Given config fails, when the web starts, then the can't start page renders, the error is logged and the app never renders", async () => {
    const spy = calls();
    const error = new Error("Web config.json is not valid");
    await start({
      load: async () => {
        throw error;
      },
      ...spy,
    });
    expect(spy.renderError).toHaveBeenCalledTimes(1);
    expect(spy.log).toHaveBeenCalledWith(error);
    expect(spy.renderApp).not.toHaveBeenCalled();
  });
});
