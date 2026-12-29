// @vitest-environment happy-dom
// Spec: agent-os/specs/2026-12-28-1400-servlex-look (B944): the page stays while the business is changed.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { type AskTechs, useAskTechs } from "./use-ask-techs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const answers = vi.hoisted(() => [] as ((value: { askedTechIds: string[] }) => void)[]);
vi.mock("../api", () => ({
  askSeveral: () => new Promise((resolve) => answers.push(resolve)),
}));

const say = vi.fn();
let asking: AskTechs | undefined;
function Page({ businessId }: { businessId: string }) {
  asking = useAskTechs(businessId, say);
  return null;
}

describe("useAskTechs", () => {
  it("Given the business is changed before the answer, then the other business hears nothing of it", async () => {
    const client = new QueryClient();
    const root = createRoot(document.createElement("div"));
    const show = (businessId: string) =>
      act(async () =>
        root.render(
          <QueryClientProvider client={client}>
            <Page businessId={businessId} />
          </QueryClientProvider>,
        ),
      );
    const askAndAnswer = async (before?: () => Promise<void>) => {
      await act(async () => asking?.onAsk("job", "Kevin Brooks", ["mike"]));
      await before?.();
      await act(async () => answers.shift()?.({ askedTechIds: ["mike"] }));
    };

    await show("a");
    await askAndAnswer();
    expect(say).toHaveBeenCalledWith("Kevin Brooks: 1 tech asked");
    say.mockClear();
    await askAndAnswer(() => show("b"));
    expect(say).not.toHaveBeenCalled();
    act(() => root.unmount());
  });
});
