// Spec: agent-os/specs/2026-12-15-2150-web-team-settings (join link shown once), moved down from team for
// agent-os/specs/2026-12-23-0045-web-invite-form-panel (B479). AI review on PR 350: the join token
// leaves memory when the form is reset, not 5 minutes later from the cache.
// Assumed shape: `useInvite({ businessId, onChanged, onLost })` gives `step`, `main` and `reset`, and
// `<InviteBody invite={view} />` draws the step's fields. No network: getApi is a fake.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { browser, clearWays, stubWays } from "../../../test/browser-ways.fake";
import { InviteBody, useInvite } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TOKEN = "k7Qx9_abc-123";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }, input: { body?: Record<string, unknown> }) => {
      if (route.id !== "createInvite") return { ok: false, error: { code: "not_found" } };
      const invite = {
        id: "0193b6a0-7c00-7000-8000-0000000000e1",
        email: null,
        techPercent: 35,
        expiresAt: "2026-12-29T20:10:00.000Z",
        ...input.body,
      };
      const link = `https://app.example.com/join#t=${TOKEN}`;
      return { ok: true, value: { invite, token: TOKEN, link } };
    },
  }),
}));

let root: Root;
let host: HTMLElement;
let client: QueryClient;
let view: ReturnType<typeof useInvite>;
const onChanged = vi.fn();
const onLost = vi.fn();

function Probe() {
  view = useInvite({ businessId: BUSINESS, onChanged, onLost });
  return <InviteBody invite={view} />;
}

const cachedTokens = () =>
  client
    .getMutationCache()
    .getAll()
    .filter((m) => JSON.stringify(m.state.data ?? null).includes(TOKEN));

async function type(label: string, text: string) {
  const found = [...host.querySelectorAll("label")].find((one) => one.textContent === label);
  const input = document.getElementById(found?.htmlFor ?? "");
  if (!(input instanceof HTMLInputElement)) throw new Error(`No field "${label}"`);
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  await act(async () => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(async () => {
  stubWays();
  onChanged.mockClear();
  onLost.mockClear();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  client.clear();
  clearWays();
});

describe("invite form", () => {
  it("drops the join token from the mutation cache when the form is reset", async () => {
    await type("Mobile phone", "(512) 555-0163");
    await type("Name", "Luis Perez");
    await act(async () => view.main.onPress());
    await vi.waitFor(() => expect(view.step).toBe("ready"));
    const held = browser.texts.some((href) => href.includes(TOKEN));

    await act(async () => view.reset());

    expect(held).toBe(true);
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(onLost).not.toHaveBeenCalled();
    expect(view.step).toBe("form");
    expect(JSON.stringify(view)).not.toContain(TOKEN);
    expect(host.innerHTML).not.toContain(TOKEN);
    await vi.waitFor(() => expect(cachedTokens()).toHaveLength(0));
  });
});
