// The alert that tells us emails stopped, read as text: only a person's apply makes it real.
// Specs: agent-os/specs/2026-12-23-1647-email-stopped-alert and 2026-12-23-2047-links-out-of-logs
// (the "rejected" line)
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const bootstrap = join(root, "infra/terraform/bootstrap");
const readTf = (name) => {
  const path = join(bootstrap, name);
  // Whole-line comments out: a rule named only in a comment must not pass.
  return existsSync(path) ? readFileSync(path, "utf8").replace(/^\s*#.*$/gm, "") : "";
};
const alerts = readTf("alerts.tf");

/** The text between the brackets that open at the end of `head`, or "" when it is missing. */
function inside(text, head) {
  const at = text.indexOf(head);
  if (at < 0) return "";
  const start = at + head.length;
  const [open, close] = head.at(-1) === "[" ? ["[", "]"] : ["{", "}"];
  let depth = 1;
  for (let i = start; i < text.length; i++) {
    if (text[i] === open) depth++;
    if (text[i] === close && --depth === 0) return text.slice(start, i);
  }
  return "";
}
const quoted = (text) => [...text.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
const flat = (text) => text.replace(/\s+/g, " ");

const channel = inside(alerts, 'resource "google_monitoring_notification_channel" "email" {');
const policy = inside(alerts, 'resource "google_monitoring_alert_policy" "emails_stopped" {');
const events = quoted(inside(alerts, "email_stopped_events = ["));
const filterText = alerts.match(/email_stopped_filter = <<-EOT\n([\s\S]*?)\n\s*EOT/)?.[1] ?? "";
const filter = flat(filterText).trim();

const apiSource = readdirSync(join(root, "apps/api/src"), { recursive: true })
  .filter((file) => file.endsWith(".ts") && !file.endsWith(".test.ts"))
  .map((file) => readFileSync(join(root, "apps/api/src", file), "utf8"))
  .join("\n");
// `logger.error("name"`, or the `alert("name", "error"` helper of platform/email-cap.ts.
const logged = new Set(
  [
    ...apiSource.matchAll(/\.(?:warn|error|fatal)\(\s*"([^"]+)"/g),
    ...apiSource.matchAll(/\balert\(\s*"([^"]+)",\s*"(?:warn|error)"/g),
  ].map((match) => match[1]),
);

describe("emails stopped alert: what fires", () => {
  it("Given the alert's event list, when the API source is read, then every name is logged there", () => {
    assert.ok(events.length > 0, "alerts.tf has no email_stopped_events");
    assert.deepEqual(
      events.filter((name) => !logged.has(name)),
      [],
    );
  });

  it("Given an email event that failed or hit a cap, when the API logs it, then it is in the list", () => {
    const stopped = [...logged].filter((name) =>
      /^(invite_)?email_\w*_(failed|reached)$/.test(name),
    );

    assert.ok(stopped.length >= 6, `found only ${stopped}: did the way we log change?`);
    assert.deepEqual(
      stopped.filter((name) => !events.includes(name)),
      [],
      "add it to email_stopped_events in infra/terraform/bootstrap/alerts.tf",
    );
  });

  it("Given a customer email that failed for good, when the filter is read, then the error's name matches, whatever the message", () => {
    assert.ok(
      filter.includes('(severity>=ERROR AND jsonPayload.error.name="EmailSendFailed")'),
      filter,
    );
    // The filter needs both fields on the line.
    const customerEmails = [...apiSource.matchAll(/\.error\("[^"]+ email failed", (.*)\);/g)];
    assert.ok(customerEmails.length >= 5);
    for (const [line, fields] of customerEmails) assert.equal(fields, "{ error, reason }", line);
  });

  it("Given `reason` `rejected`, when the alert's filter is read, then every line with it is left out, and a line with no `reason` is not", () => {
    const lines = filterText.split("\n").map((line) => line.trim());
    const before = lines.slice(0, -1).join(" ");

    // On its own line, outside every bracket, it counts for all lines. `NOT a="b"` is true when the
    // field is missing (the cap lines); `a!="b"` is not.
    assert.equal(lines.at(-1), 'NOT jsonPayload.reason="rejected"');
    assert.equal(before.split("(").length, before.split(")").length, before);
    assert.doesNotMatch(before, /jsonPayload\.reason/);
  });

  it("Given the filter, when it is read, then it covers only the API service and not the near-cap line", () => {
    assert.match(
      filter,
      /^resource\.type="cloud_run_revision" resource\.labels\.service_name="jovi-api" severity>=WARNING \(jsonPayload\.message=\(/,
    );
    assert.match(filter, /\$\{join\(" OR ", [^}]*local\.email_stopped_events[^}]*\)\}/);
    assert.ok(!alerts.includes("email_daily_cap_near"));
    assert.match(
      inside(policy, "condition_matched_log {"),
      /filter\s*=\s*local\.email_stopped_filter/,
    );
  });
});

// Spec: agent-os/specs/2026-12-24-0430-email-cap-fair
describe("emails stopped alert: papers that wait and Resend's quota", () => {
  it("Given the alert list in `alerts.tf`, when it is read, then it has both new names", () => {
    assert.deepEqual(
      ["email_receipts_cap_reached", "email_provider_quota_reached"].filter(
        (name) => !events.includes(name),
      ),
      [],
    );
  });
});

describe("emails stopped alert: who hears", () => {
  it("Given each environment, when the Terraform is read, then it has one email channel and one policy that uses it", () => {
    for (const block of [channel, policy]) {
      assert.match(block, /for_each\s*=\s*var\.environments/);
      assert.match(block, /project\s*=\s*each\.value\.project_id/);
    }
    assert.match(channel, /type\s*=\s*"email"/);
    assert.match(
      policy,
      /notification_channels\s*=\s*\[google_monitoring_notification_channel\.email\[each\.key\]\.name\]/,
    );
    assert.equal(alerts.match(/^resource "/gm)?.length, 2);
  });

  it("Given many failures, when the policy is read, then it sends at most one email an hour", () => {
    assert.match(inside(policy, "notification_rate_limit {"), /period\s*=\s*"3600s"/);
    assert.match(inside(policy, "alert_strategy {"), /auto_close\s*=\s*"86400s"/);
  });

  it("Given no alert_email, when the variable is read, then it has no default and refuses a value that is not an address", () => {
    const variable = inside(readTf("variables.tf"), 'variable "alert_email" {');
    const rule = variable.match(/regex\("([^"]+)", var\.alert_email\)/)?.[1];

    assert.ok(rule, "no regex rule on alert_email");
    assert.doesNotMatch(variable, /default\s*=/);
    const isAddress = new RegExp(rule.replaceAll("\\\\", "\\"));
    assert.ok(isAddress.test("alerts@example.com"));
    for (const bad of ["", "alerts", "alerts.example.com", "a@b.c, d@e.f"])
      assert.ok(!isAddress.test(bad), bad);
  });
});

describe("emails stopped alert: what the email says", () => {
  it("Given the alert's text, when step 1 is read, then it is one whole sentence that names the reason", () => {
    const text = flat(inside(policy, "documentation {"));

    assert.match(
      text,
      /1\. The log line says which kind, and its `reason`: \[open the logs\]\(https:[^)]+\)\. One mistyped address should not send this email 2\./,
    );
  });
});

describe("emails stopped alert: privacy and access", () => {
  it("Given the alert's text and labels, when they are read, then no log value is copied and the address comes only from the variable", () => {
    assert.ok(alerts, "no alerts.tf");
    assert.doesNotMatch(alerts, /label_extractors/);
    assert.match(channel, /email_address\s*=\s*var\.alert_email/);
    assert.doesNotMatch(alerts, /[\w.+-]+@[\w-]+\.\w+/);
    assert.match(readTf("terraform.tfvars.example"), /^alert_email\s*=\s*"[^"@]+@example\.com"/m);
  });

  it("Given the CI identities, when their roles are read, then none is for Monitoring or Logging", () => {
    for (const list of ["apply_roles = [", "plan_roles = ["]) {
      const roles = quoted(inside(readTf("main.tf"), list));
      assert.ok(roles.length > 0, list);
      assert.deepEqual(
        roles.filter((role) => /monitoring|logging/i.test(role)),
        [],
      );
    }
  });
});
