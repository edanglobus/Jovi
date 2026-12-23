// Links in customer emails need no login, so Google's request log must not keep them. Terraform is
// read as text: only a person's apply makes it real.
// Spec: agent-os/specs/2026-12-23-2047-links-out-of-logs
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");
const bootstrap = "infra/terraform/bootstrap";

/** The items of `name = ["a", "b"]`, joined as Terraform's join() does. */
function joinedList(text, separator, name) {
  const items = text.match(new RegExp(`^\\s*${name}\\s*=\\s*\\[([^\\]]*)\\]`, "m"))?.[1] ?? "";
  return [...items.matchAll(/"([^"]+)"/g)].map((match) => match[1]).join(separator);
}
/** The text of `name = "..."` or `name = <<-EOT ... EOT`, or "" when it is missing. */
function textOf(text, name) {
  const heredoc = text.match(
    new RegExp(`^\\s*${name}\\s*=\\s*<<-?EOT\\n([\\s\\S]*?)\\n\\s*EOT`, "m"),
  );
  if (heredoc) return heredoc[1];
  const quoted = text.match(new RegExp(`^\\s*${name}\\s*=\\s*"((?:[^"\\\\]|\\\\.)*)"`, "m"));
  return quoted?.[1].replace(/\\(["\\])/g, "$1") ?? "";
}

// Whole-line comments out: a rule named only in a comment must not pass. Then `join()` of a local
// list and plain locals are filled in, as Terraform would.
const terraform = readdirSync(join(root, bootstrap))
  .filter((file) => file.endsWith(".tf"))
  .map((file) => read(`${bootstrap}/${file}`).replace(/^\s*#.*$/gm, ""))
  .join("\n")
  .replace(/\$\{join\("([^"]*)", local\.(\w+)\)\}/g, (_, separator, name, _at, all) =>
    joinedList(all, separator, name),
  )
  .replace(/\$\{local\.(\w+)\}/g, (whole, name, _at, all) => textOf(all, name) || whole);

const exclusions = [
  ...terraform.matchAll(/^resource "google_logging_project_exclusion" "\w+" \{\n([\s\S]*?)\n\}/gm),
].map((match) => match[1]);
const block = exclusions[0] ?? "";
const filterLocal = block.match(/^\s*filter\s*=\s*local\.(\w+)/m)?.[1];
const filter = (filterLocal ? textOf(terraform, filterLocal) : textOf(block, "filter"))
  .replace(/\s+/g, " ")
  .trim();
// Two lines side by side mean AND. Nothing else may be in the filter.
const [, urlPattern, refererPattern] =
  filter.match(
    /^log_id\("run\.googleapis\.com\/requests"\) \(httpRequest\.requestUrl=~"([^"]+)" OR httpRequest\.referer=~"([^"]+)"\)$/,
  ) ?? [];

/** Google writes "any case" as (?i) in front, JavaScript as a flag. */
function leftOut(pattern, url) {
  assert.ok(
    pattern,
    `no filter for link tokens in ${bootstrap}, or not the expected one: "${filter}"`,
  );
  const anyCase = pattern.startsWith("(?i)");
  return new RegExp(anyCase ? pattern.slice(4) : pattern, anyCase ? "i" : "").test(url);
}

const TOKEN = `v1.${"aB3_-".repeat(12)}`;
const ID = "0193b6a0-7c00-7000-8000-0000000000a0";
// The log holds the whole address, not only the path.
const HOST = "https://jovi-api-abc123-uc.a.run.app";
const links = ["/e/", "/r/", "/logo/", "/email/unsubscribe/"].flatMap((path) => [
  `${HOST}${path}${TOKEN}`,
  `${HOST}${path.toUpperCase()}${TOKEN}`,
  `${HOST}${path}${TOKEN}?utm_source=email`,
]);

// Read as text: node can't import the contract (its imports have no file endings).
const contract = readdirSync(join(root, "packages/shared/src/contract"))
  .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
  .map((file) => read(`packages/shared/src/contract/${file}`))
  .join("\n");
const pages = [...contract.matchAll(/= definePage\(\{([\s\S]*?)\n\}\);/g)].map(
  (match) => match[1].match(/^\s*path: "([^"]+)"/m)?.[1],
);
// A test of the API keeps this file the same as the contract.
const apiPaths = [...read("apps/api/openapi.yaml").matchAll(/^ {2}(\/\S+):$/gm)].map(
  (match) => match[1],
);

describe("link tokens stay out of the request log", () => {
  it("Given each environment, when bootstrap is read, then it has one log exclusion, on, in that environment's project", () => {
    assert.equal(exclusions.length, 1, "log exclusions in bootstrap");
    assert.match(block, /^\s*for_each\s*=\s*var\.environments$/m);
    assert.match(block, /^\s*project\s*=\s*each\.value\.project_id$/m);
    assert.doesNotMatch(block, /^\s*disabled\s*=\s*(?!false\s*$)/m);
  });

  it("Given a request line whose URL is an estimate, receipt, logo or unsubscribe link (also in capitals, or with a query), when the filter's pattern is tried, then it matches", () => {
    const kept = links.filter((url) => !leftOut(urlPattern, url));

    assert.deepEqual(kept, []);
  });

  it("Given a request line whose referer is such a link, when the filter is read, then it is left out too", () => {
    const kept = links.filter((url) => !leftOut(refererPattern, url));

    assert.deepEqual(kept, []);
  });

  it("Given every public page in the contract with a value in its path, when the pattern is tried, then it matches (a new link can't be forgotten)", () => {
    const withValue = pages.filter((path) => path?.includes("{"));

    const kept = withValue.filter(
      (path) => !leftOut(urlPattern, HOST + path.replace(/\{\w+\}/g, TOKEN)),
    );

    assert.ok(withValue.length >= 6, `found only ${withValue}: did the way we write pages change?`);
    assert.equal(pages.length, contract.match(/\bdefinePage\(/g)?.length, "a page was not read");
    assert.ok(!pages.includes(undefined), "a page has no plain path");
    assert.deepEqual(kept, [], `add it to the path list in ${bootstrap}/logs.tf`);
  });

  it("Given every /v1, /auth and /health route, when the pattern is tried, then none matches", () => {
    const hidden = apiPaths.filter((path) =>
      leftOut(urlPattern, HOST + path.replace(/\{\w+\}/g, ID)),
    );

    assert.ok(apiPaths.length > 100, `found only ${apiPaths.length} routes in openapi.yaml`);
    for (const start of ["/v1/", "/auth/", "/health"])
      assert.ok(
        apiPaths.some((path) => path.startsWith(start)),
        start,
      );
    assert.deepEqual(hidden, [], "the request log would lose these routes");
  });

  it("Given the filter, when it is read, then it covers only run.googleapis.com/requests, so the API's own lines stay", () => {
    assert.match(filter, /^log_id\("run\.googleapis\.com\/requests"\) \(/);
    assert.ok(urlPattern && refererPattern, filter);
  });
});
