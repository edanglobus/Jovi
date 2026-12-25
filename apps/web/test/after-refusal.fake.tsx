// What a page shows after a read of it is refused (B566): the page on the app's own query client, and the
// text of every draw since the refusal came. Never shipped. On top of jobs-page.fake.tsx; a page of any
// other fake goes in `<OnAppClient>` too: the inner client is the one its hooks use.
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, Profiler, type ReactNode } from "react";
import { vi } from "vitest";
import { createQueryClient } from "../src/query-client";
import { dialog, later, settle, shown, words } from "./jobs-page.fake";

/** Every code of a refusal, as the API sends them. */
export const REFUSALS = ["not_found", "permission_denied", "no_business"] as const;
export type Refusal = (typeof REFUSALS)[number];

const failure = (status: number, code: string) => ({
  ok: false as const,
  status,
  error: { code, message: "No", details: [] },
});
export const refusal = (code: Refusal) => failure(code === "not_found" ? 404 : 403, code);
export const serverError = () => failure(500, "internal_error");

/** What one draw showed: the whole page, and its panel alone. */
type Draw = { page: string; panel: string };
const draws: Draw[] = [];
const look = (): Draw => ({ page: shown(), panel: words(dialog()) });

let client: QueryClient;
/** Call in `beforeEach`, before the page opens. */
export function startAppClient() {
  client = createQueryClient();
  draws.length = 0;
}

export function OnAppClient({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      {/* Told of every change of the DOM, right after it. */}
      <Profiler id="page" onRender={() => draws.push(look())}>
        {children}
      </Profiler>
    </QueryClientProvider>
  );
}

/** The client's 3 more tries of a 500 wait 1, 2 and 4 s; each ask here takes `ASK_MS`. */
const ASK_MS = 100;
const TRIES_MS = 7_000 + 4 * ASK_MS + 100;

/** Draws as a browser does. `act` keeps all draws for its end, so a flash inside it is never seen. */
async function live(go: () => void) {
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  env.IS_REACT_ACT_ENVIRONMENT = false;
  go();
  await vi.advanceTimersByTimeAsync(ASK_MS / 2);
  // What stays on screen is not drawn again, so it is looked at too.
  draws.push(look());
  await vi.advanceTimersByTimeAsync(TRIES_MS);
  env.IS_REACT_ACT_ENVIRONMENT = true;
  await settle();
}

/** Every read on screen is asked again. */
const invalidate = () => void client.invalidateQueries();
export async function askAgain() {
  act(invalidate);
  await settle();
}

/** Sets what the API answers for the read under test. */
type SetAnswer = (answer: () => unknown) => void;

/** The read is asked again (or `ask`ed) and refused. Draws are kept from the refusal on. */
export async function refuse(setAnswer: SetAnswer, code: Refusal, ask = askAgain) {
  const held = later();
  setAnswer(() => held.promise);
  await ask();
  draws.length = 0;
  await live(() => held.answer(refusal(code)));
  return look();
}

/** After `refuse`: the read is asked again and gets a 500, to its last try, as every ask from now on. */
export async function askInto500(setAnswer: SetAnswer) {
  // A moment after it is asked, so a draw while it is asked is seen too.
  setAnswer(() => new Promise((resolve) => setTimeout(() => resolve(serverError()), ASK_MS)));
  await live(invalidate);
}

/** Which of these texts any draw since the refusal showed, the one now on screen too. */
export function seenSince(texts: string[], where: keyof Draw = "page") {
  const all = [...draws, look()].map((draw) => draw[where]);
  return texts.filter((text) => all.some((draw) => draw.includes(text)));
}

/** Types in the panel's field whose label starts so, and waits for what it asks. */
export async function typeInPanel(label: string, text: string) {
  const input = [...(dialog()?.querySelectorAll("label") ?? [])]
    .find((one) => words(one).startsWith(label))
    ?.querySelector<HTMLInputElement | HTMLTextAreaElement>("input, textarea");
  if (!input) throw new Error(`No field "${label}"`);
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  const setValue = Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  await settle();
}
