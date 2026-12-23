// Spec: agent-os/specs/2026-12-15-2150-web-team-settings (join link shown once). AI review on PR 350:
// the join token leaves memory when the invite dialog closes, not 5 minutes later from the cache.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type InviteView, useInvite } from "./use-team-actions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TOKEN = "k7Qx9_abc-123";
const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

vi.mock("../api", () => ({
  teamKey: (businessId: string | null) => ["team", businessId],
}));
// sendInvite moved down to features/ui (B290).
vi.mock("../../ui", async (real) => ({
  ...(await real<typeof import("../../ui")>()),
  sendInvite: async (_businessId: string, invite: { phone: string; name: string }) => ({
    invite: { ...invite },
    token: TOKEN,
    link: `https://app.example.com/join#t=${TOKEN}`,
  }),
}));

let root: Root;
let host: HTMLElement;
let client: QueryClient;
let view: InviteView;

function Probe() {
  view = useInvite(BUSINESS, () => undefined);
  return null;
}

const cachedTokens = () =>
  client
    .getMutationCache()
    .getAll()
    .filter((m) => JSON.stringify(m.state.data ?? null).includes(TOKEN));

beforeEach(() => {
  client = new QueryClient();
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() =>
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
});

describe("invite dialog", () => {
  it("drops the join token from the mutation cache when the dialog closes", async () => {
    act(() => view.onOpen());
    act(() => view.onChange("phone", "+12125550100"));
    act(() => view.onChange("name", "Carlos"));
    await act(async () => view.onSend());
    await vi.waitFor(() => expect(view.sent?.link).toContain(TOKEN));

    await act(async () => view.onClose());

    expect(view.sent).toBeNull();
    await vi.waitFor(() => expect(cachedTokens()).toHaveLength(0));
  });
});
