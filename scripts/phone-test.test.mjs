// Spec: agent-os/specs/2026-12-27-0000-phone-app-test.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { networkConfig, releaseManifest, withoutPublic } from "./e2e/phone-build.mjs";
import { closeProblems, expected } from "./e2e/phone-money.mjs";
import { exactly, phoneWords, wordOf } from "./e2e/phone-words.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("phone test runner", () => {
  it("Given the app's words, when the test reads them by key, then each is there, and a missing key fails with its name", async () => {
    const words = await phoneWords();
    const flow = read("apps/mobile/e2e/close-job.yaml");

    for (const [name, text] of Object.entries(words)) {
      assert.ok(text.length > 0, name);
      assert.ok(flow.includes(`\${${name}}`), `close-job.yaml does not use ${name}`);
    }
    assert.throws(() => wordOf({ "tabs.me": "Me" }, "tabs.gone"), /tabs\.gone/);
  });

  it("Given a word with signs like $ or ?, when Maestro gets it, then it matches only that text", () => {
    const pattern = new RegExp(`^(?:${exactly("Close job · $245.57 (1)?")})$`);

    assert.match("Close job · $245.57 (1)?", pattern);
    assert.doesNotMatch("Close job · $245x57 (1)", pattern);
  });

  it("Given a job that is not done, or an amount, share or balance that is wrong, when the close is checked, then each wrong one is named", () => {
    const right = {
      status: "done",
      money: {
        amountCents: 24557,
        paymentMethod: "cash",
        paidTo: "tech",
        techPercent: 40,
        techCutCents: 9822,
        businessCutCents: 14735,
      },
      balanceCents: -14735,
    };

    assert.deepEqual(expected, right);
    assert.deepEqual(closeProblems(right), []);
    assert.deepEqual(closeProblems({ ...right, status: "arrived", balanceCents: 0 }), [
      "status is arrived, not done",
      "balanceCents is 0, not -14735",
    ]);
    assert.deepEqual(closeProblems({ ...right, money: { ...right.money, techCutCents: 9823 } }), [
      "money.techCutCents is 9823, not 9822",
    ]);
    assert.deepEqual(closeProblems({ status: "done", money: {}, balanceCents: -14735 }).length, 6);
  });
});

describe("phone test build", () => {
  it("Given the test's build, when its network rules are read, then plain http is allowed to 127.0.0.1 only", () => {
    assert.match(networkConfig, /<base-config cleartextTrafficPermitted="false" \/>/);
    assert.deepEqual(networkConfig.match(/cleartextTrafficPermitted="true"/g)?.length, 1);
    assert.deepEqual(networkConfig.match(/<domain [^>]*>[^<]*<\/domain>/g), [
      '<domain includeSubdomains="false">127.0.0.1</domain>',
    ]);
    assert.doesNotMatch(releaseManifest, /usesCleartextTraffic|debuggable/);
  });

  it("Given a shell with an EXPO_PUBLIC_ value of its own, when the app is built, then the build does not get it", () => {
    const env = withoutPublic({ PATH: "/bin", EXPO_PUBLIC_SENTRY_DSN: "https://mine.example" });

    assert.deepEqual(env, { PATH: "/bin" });
  });

  it("Given `app.json`, `app.config.ts` and `eas.json`, when they are read, then nothing allows plain http", () => {
    for (const file of ["app.json", "app.config.ts", "eas.json"]) {
      assert.doesNotMatch(
        read(`apps/mobile/${file}`),
        /cleartext|networkSecurityConfig|phone-build|e2e/i,
        file,
      );
    }
    // Expo's servers never get a folder made here.
    assert.match(read(".easignore"), /^apps\/mobile\/android\/$/m);
  });
});

describe("phone-test workflow", () => {
  const workflow = read(".github/workflows/phone-test.yml");

  it("Given a PR into develop, when CI runs, then the phone test runs; on other PRs only with the label phone-test", () => {
    assert.match(
      workflow,
      /^on:\n {2}pull_request:\n(?: {4}#[^\n]*\n)* {4}types: \[opened, synchronize, reopened, ready_for_review, labeled, edited\]/m,
    );
    assert.match(
      workflow,
      /\(github\.base_ref == 'develop' && !github\.event\.pull_request\.draft\) \|\|\s+contains\(github\.event\.pull_request\.labels\.\*\.name, 'phone-test'\)/,
    );
    assert.match(workflow, /run: pnpm e2e:phone:build/);
    assert.match(workflow, /script: pnpm e2e:phone\n/);
  });

  it("Given phone-test.yml, when it is read, then it uses no secret, checks Maestro's SHA-256, and keeps logs only of a failed run", () => {
    assert.doesNotMatch(workflow, /secrets\.|github\.token/);
    assert.doesNotMatch(workflow, /pull_request_target|environment:|continue-on-error/);
    assert.match(workflow, /^permissions:\n {2}contents: read\n\n/m);
    assert.match(workflow, /MAESTRO_SHA256: [0-9a-f]{64}\n/);
    assert.match(workflow, /sha256sum --check/);
    assert.match(workflow, /uses: reactivecircus\/android-emulator-runner@[0-9a-f]{40} /);
    assert.match(workflow, /if: failure\(\)\n\s+uses: actions\/upload-artifact/);
  });
});
