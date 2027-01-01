// Spec: agent-os/specs/2026-12-23-0041-terms-privacy-pages (Links), the phone. The logic of the
// `LegalLinks` component is plain .ts; the two screens' wiring is checked on disk.
// Assumed: `createLegalLinks({ apiUrl, openUrl })` in legal-links.ts gives `view()`, null when nothing
// may show, else `{ sentence, links: [{ label, url }], failed }`, and `open(url)`.
import { LEGAL_PAGES } from "@jovi/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

interface LegalLinks {
  view(): {
    sentence: string;
    links: { label: string; url: string }[];
    failed: string | null;
  } | null;
  open(url: string): Promise<void>;
}
type Create = (deps: {
  apiUrl: string | undefined;
  /** Rejects when no app opens it. */
  openUrl: (url: string) => Promise<unknown>;
}) => LegalLinks;

// The app has no @types/node, so type just the fs call we use.
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as { readFileSync(path: URL, encoding: "utf8"): string };

const API = "https://api.example.com";
const TERMS = `${API}/terms`;
const PRIVACY = `${API}/privacy`;
const legal = LEGAL_PAGES as { areLive: boolean };
const wasLive = legal.areLive;

/** Loaded per test, so a missing file fails each test with its own reason. */
async function linksAt(
  apiUrl: string | undefined,
  openUrl: (url: string) => Promise<unknown> = async () => undefined,
) {
  const path = "./legal-links";
  const { createLegalLinks } = (await import(/* @vite-ignore */ path)) as {
    createLegalLinks: Create;
  };
  return createLegalLinks({ apiUrl, openUrl });
}

afterEach(() => {
  legal.areLive = wasLive;
});

describe("Terms and Privacy on Welcome and create account (B325)", () => {
  it("Given phone Welcome and create account, then the agree sentence shows with a Terms and a Privacy link that open the pages on the API's address", async () => {
    const openUrl = vi.fn(async () => undefined);
    const links = await linksAt(API, openUrl);

    await links.open(TERMS);
    await links.open(PRIVACY);

    expect(links.view()).toEqual({
      sentence: "By continuing, you agree to the Terms and Privacy Policy.",
      words: ["By continuing you agree to the", "and the"],
      links: [
        { label: expect.stringMatching(/^Terms/), url: TERMS },
        { label: expect.stringMatching(/^Privacy/), url: PRIVACY },
      ],
      failed: null,
    });
    expect(openUrl.mock.calls).toEqual([[TERMS], [PRIVACY]]);
  });

  it("Given Welcome, then the mascot waves beside the app; he does not peek (B541)", () => {
    const welcome = new URL("./screens/WelcomeScreen.tsx", import.meta.url);

    expect(fs.readFileSync(welcome, "utf8")).toContain("<MascotWithApp />");
  });

  it.each(["WelcomeScreen", "CreateAccountScreen"])(
    "Given phone %s, then it shows `LegalLinks` and no agree sentence of its own",
    (screen) => {
      const source = fs.readFileSync(new URL(`./screens/${screen}.tsx`, import.meta.url), "utf8");

      expect(source).toContain("<LegalLinks");
      expect(source).not.toContain('t("auth.welcome.terms")');
    },
  );

  it("Given the phone can't open the browser, when a link is tapped, then a line says so and names the address; the next try that works clears it", async () => {
    let works = false;
    const links = await linksAt(API, async () => {
      if (!works) throw new Error("no browser");
    });

    await links.open(PRIVACY);
    const failed = links.view()?.failed;
    works = true;
    await links.open(PRIVACY);

    expect(failed).toMatch(/open/i);
    expect(failed).toContain(PRIVACY);
    expect(links.view()?.failed).toBeNull();
  });

  it("Given the pages are not live or the phone has no API address, then no sentence and no link shows", async () => {
    const noAddress = (await linksAt(undefined)).view();
    legal.areLive = false;
    const notLive = (await linksAt(API)).view();

    expect([noAddress, notLive]).toEqual([null, null]);
  });
});
