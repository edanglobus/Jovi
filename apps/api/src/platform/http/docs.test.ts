import { readFileSync } from "node:fs";
import { apiRoutes, buildOpenApi } from "@jovi/shared";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { createApp } from "../../app";
import { createLogger } from "../logger";
import { createFakeErrorReporter } from "../monitoring";
import { rejectAllTokens } from "./token";

const appWithDocs = (docs: boolean) =>
  createApp({
    logger: createLogger("fatal"),
    errorReporter: createFakeErrorReporter(),
    verifyToken: rejectAllTokens,
    docs,
  });

const committed = new URL("../../../openapi.yaml", import.meta.url);

/** Half a second alone, but it builds the whole contract, and on a busy CI machine it took over 5 s. */
const WHOLE_CONTRACT_MS = 30_000;

describe("drift (CI)", { timeout: WHOLE_CONTRACT_MS }, () => {
  it("Given the committed openapi.yaml, when it differs from the contract, then the test fails and says to run pnpm contract", () => {
    // Compared as data, so formatting and the header comment don't matter.
    const built = JSON.parse(JSON.stringify(buildOpenApi(apiRoutes)));

    expect(
      parse(readFileSync(committed, "utf8")),
      "apps/api/openapi.yaml is out of date. Run `pnpm contract` and commit it.",
    ).toEqual(built);
  });
});

describe("docs viewer", { timeout: WHOLE_CONTRACT_MS }, () => {
  it("Given docs are on, when GET /openapi.json, then it returns the contract document (JSON, for the viewer)", async () => {
    const response = await appWithDocs(true).request("/openapi.json");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(buildOpenApi(apiRoutes));
  });

  it("Given docs are on, when GET /docs, then it returns a viewer page whose script is pinned with an integrity hash", async () => {
    const response = await appWithDocs(true).request("/docs");
    const html = await response.text();

    expect(response.headers.get("content-type")).toContain("text/html");
    expect(html).toMatch(
      /src="https:\/\/cdn\.jsdelivr\.net\/npm\/@scalar\/api-reference@\d+\.\d+\.\d+\//,
    );
    expect(html).toMatch(/integrity="sha384-[\w+/=]+"/);
    expect(html).toContain('"/openapi.json"');
    expect(response.headers.get("content-security-policy")).toContain("connect-src 'self'");
  });

  it("Given docs are off, when GET /docs or /openapi.json, then it gets 404", async () => {
    const app = appWithDocs(false);

    expect((await app.request("/docs")).status).toBe(404);
    expect((await app.request("/openapi.json")).status).toBe(404);
  });
});
