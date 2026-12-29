import { describe, expect, it } from "vitest";
import { emailAmount, emailButton, emailCode, emailLine, emailPage } from "./email-html";

const words = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Spec: agent-os/specs/2026-12-27-2359-joining-and-customer-mail (Emails)
describe("the email frame", () => {
  it("Given a business with no logo, then its initials and name come first, then the heading, the body and the footer", () => {
    const html = emailPage({
      from: { name: "Lock Pros of Austin" },
      title: "Thanks for choosing us.",
      body: emailLine("Lockout") + emailButton("See your receipt", "https://x.test/r?a=1&b=2"),
      footer: "412 7th St",
    });

    expect(words(html)).toBe(
      "LP Lock Pros of Austin Thanks for choosing us. Lockout See your receipt 412 7th St",
    );
    expect(html).toContain('href="https://x.test/r?a=1&amp;b=2"');
    expect(html).not.toContain("<img");
  });

  it("Given an amount, then it stands large with one quiet line under it; with no heading none is made (B940)", () => {
    const html = emailPage({
      from: { name: "Lock Pros" },
      body: emailLine("Hi Sarah,") + emailAmount("$469.81", "Estimate E-7 <1>"),
      footer: "412 7th St",
    });

    expect(words(html)).toBe("LP Lock Pros Hi Sarah, $469.81 Estimate E-7 &lt;1&gt; 412 7th St");
    expect(html).not.toContain("<h1");
    // The small print stands inside the one card, over its last three closing tags.
    expect(html).toMatch(/412 7th St<\/div><\/div><\/div><\/div>$/);
  });

  it("Given a logo, then it stands in the place of the initials", () => {
    const html = emailPage({
      from: { name: "Lock Pros", logoUrl: "https://x.test/logo" },
      title: "Hi",
      body: "",
      footer: "",
    });

    expect(html.match(/<img/g)).toHaveLength(1);
    expect(words(html)).toBe("Lock Pros Hi");
  });

  it("Given words with < > & and quotes, then every one is escaped", () => {
    const raw = `<b>"A" & B</b>`;

    const html = emailPage({
      from: { name: raw, logoUrl: raw },
      title: raw,
      body: emailLine(raw) + emailCode(raw) + emailButton(raw, raw),
      footer: "",
    });

    expect(html).not.toContain("<b>");
    expect(html).not.toContain('"A"');
  });
});
