// The estimate's API calls, and the two writes that read again first (B485, moved down from the web's
// B334): they know a lost answer, and never write over someone else. A failure throws its error code.
import type { ActionKeys } from "./action-keys";
import { codeOf, isGoneCode, valueOrThrow } from "./contract/api-failure";
import type { ApiClient, ApiResult, CallInput } from "./contract/client";
import {
  createEstimate,
  decideEstimateByHand,
  type Estimate,
  editEstimate,
  getEstimate,
  getJobEstimate,
  resendEstimate,
  reviseEstimate,
  sendEstimate,
} from "./contract/estimates";
import type { EstimateFormBody } from "./estimate-form";
import { type HeldEstimate, hasMoved, holdsBody } from "./estimate-rules";

/** What a write is over: the estimate as the person saw it, never as a later read. */
export type SeenEstimate = Pick<Estimate, "id" | "updatedAt">;
export type EstimateHandDecision = Omit<
  CallInput<typeof decideEstimateByHand>["body"],
  "businessId"
>;

const estimateIn = (answer: ApiResult<{ estimate: Estimate }>) => valueOrThrow(answer).estimate;

type KeyedRoute =
  | typeof sendEstimate
  | typeof resendEstimate
  | typeof reviseEstimate
  | typeof decideEstimateByHand;

// The phone's bundle has a hard limit, and an async function costs far more there than a `then`.
export function estimateCalls(api: Pick<ApiClient, "call">, businessId: string) {
  /** A write on one version that must land once. */
  const once = <Route extends KeyedRoute>(
    route: Route,
    estimateId: string,
    body: Omit<CallInput<Route>["body"], "businessId">,
    idempotencyKey: string,
  ): Promise<Estimate> => {
    const input = { params: { estimateId }, body: { businessId, ...body }, idempotencyKey };
    return api.call(route as typeof sendEstimate, input).then(estimateIn);
  };
  const query = { businessId };

  /** With the version a draft fixes: that one may be approved meanwhile. */
  function withPrevious(newest: Estimate): HeldEstimate | Promise<HeldEstimate> {
    const estimateId = newest.previousVersionId;
    if (newest.status !== "draft" || estimateId === null) return { newest, previous: null };
    return api
      .call(getEstimate, { params: { estimateId }, query })
      .then((answer) => ({ newest, previous: estimateIn(answer) }));
  }

  return {
    /**
     * The newest version, and the one a draft fixes. Null when the API refuses the read: an answer, so
     * what was held stops showing at once.
     */
    readEstimate: (jobId: string): Promise<HeldEstimate | null> =>
      api.call(getJobEstimate, { params: { jobId }, query }).then((answer) => {
        const code = answer.ok ? null : answer.error.code;
        if (code === "not_found") return { newest: null, previous: null };
        return isGoneCode(code) ? null : withPrevious(estimateIn(answer));
      }),

    createDraft: (jobId: string, body: EstimateFormBody, idempotencyKey: string) =>
      api
        .call(createEstimate, {
          params: { jobId },
          body: { businessId, ...body },
          idempotencyKey,
        })
        .then(estimateIn),

    editDraft: ({ id, updatedAt }: SeenEstimate, body: EstimateFormBody) =>
      api
        .call(editEstimate, {
          params: { estimateId: id },
          body: { businessId, ...body, updatedAt },
        })
        .then(estimateIn),

    sendDraft: ({ id, updatedAt }: SeenEstimate, key: string) =>
      once(sendEstimate, id, { updatedAt }, key),

    /** Emails a sent one again; the API sends nothing when its email is already on its way (B532). */
    resendEmail: (id: string, key: string) => once(resendEstimate, id, {}, key),

    newVersion: (id: string, key: string) => once(reviseEstimate, id, {}, key),

    decideByHand: (id: string, decision: EstimateHandDecision, key: string) =>
      once(decideEstimateByHand, id, decision, key),
  };
}
export type EstimateCalls = ReturnType<typeof estimateCalls>;

/** The estimate as it is right now; null when it is refused or the page was left. */
type ReadNow = () => Promise<HeldEstimate | null>;
type NotWritten = { kind: "changed" } | { kind: "gone" };

/** Saves over the draft the person saw; `changed` when that one moved, and nothing is written then. */
export async function saveDraftOver({
  read,
  edit,
  from,
  body,
}: {
  read: ReadNow;
  edit: EstimateCalls["editDraft"];
  from: Estimate;
  body: EstimateFormBody;
}): Promise<{ kind: "saved"; held: HeldEstimate } | NotWritten> {
  /** A try from before that landed counts, though its answer got lost. */
  const asSaved = (now: HeldEstimate | null) => {
    if (!now) return { kind: "gone" } as const;
    return holdsBody(now.newest, body)
      ? ({ kind: "saved", held: now } as const)
      : ({ kind: "changed" } as const);
  };
  const now = await read();
  const before = asSaved(now);
  if (!now || before.kind !== "changed" || hasMoved(now.newest, from)) return before;
  try {
    const newest = await edit(from, body);
    return { kind: "saved", held: { newest, previous: now.previous } };
  } catch (error) {
    if (codeOf(error) !== "estimate_changed") throw error;
    // The change may be this same save, which landed late.
    return asSaved(await read());
  }
}

/** Sends the draft the person saw, once: a try that landed before counts, though its answer got lost. */
export async function sendSeenDraft({
  read,
  send,
  seen,
  keys,
}: {
  read: ReadNow;
  send: EstimateCalls["sendDraft"];
  seen: Estimate;
  keys: ActionKeys;
}): Promise<{ kind: "sent"; held: HeldEstimate } | NotWritten> {
  // With updatedAt: a send of another saved draft is another action, with its own key.
  const action = ["send", seen.id, seen.updatedAt];
  const wasTried = keys.has(action);
  const now = await read();
  if (!now) return { kind: "gone" };
  if (hasMoved(now.newest, seen)) {
    const isSent = now.newest?.id === seen.id && now.newest.status === "sent";
    return wasTried && isSent ? { kind: "sent", held: now } : { kind: "changed" };
  }
  const newest = await keys.withKey(action, (key) => send(seen, key));
  return { kind: "sent", held: { newest, previous: null } };
}
