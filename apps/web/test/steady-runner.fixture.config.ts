import { defineConfig } from "vitest/config";
import { dom } from "../vitest.config";

/** The `dom` project as it is, on the fixture only. */
export default defineConfig({
  test: { ...dom, include: ["test/steady-runner.fixture.tsx"] },
});
