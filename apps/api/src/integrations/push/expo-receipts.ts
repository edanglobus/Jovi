// Expo push receipts adapter (B360). Tests pass a fake fetch; nothing here may log a token,
// ticket id or Expo message.
import { type PushFailReason, type PushReceipt, type PushReceipts, PushSendFailed } from "./port";

const url = "https://exp.host/--/api/v2/push/getReceipts";
const timeoutMs = 10_000;
// Expo reads at most 1000 ids per call.
const chunkSize = 1000;

interface ExpoReceiptsOptions {
  accessToken: string;
  fetch: typeof globalThis.fetch;
}

type Receipt = { status?: unknown; details?: { error?: unknown } } | undefined;

/** Expo's short code (DeviceNotRegistered), never its message: it may hold the token. */
function receiptOf(receipt: Receipt): PushReceipt | undefined {
  if (receipt?.status === "ok") return { ok: true };
  if (receipt?.status !== "error") return undefined;
  const error = receipt.details?.error;
  const word = typeof error === "string" && /^[A-Za-z]{1,50}$/.test(error);
  return { ok: false, error: word ? error : "unknown" };
}

/** Receipts have no rejected: a bad ids call is ours to retry, so anything but 401/403 waits. */
const reasonFor = (status: number): PushFailReason =>
  status === 401 || status === 403 ? "not_allowed" : "unavailable";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function createExpoPushReceipts({ accessToken, fetch }: ExpoReceiptsOptions): PushReceipts {
  async function readChunk(ids: string[], into: Map<string, PushReceipt>) {
    let answer: Response;
    try {
      answer = await fetch(url, {
        method: "POST",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
          accept: "application/json",
        },
        body: JSON.stringify({ ids }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      // Not kept as cause: the error may hold the request.
      throw new PushSendFailed("unavailable");
    }
    if (!answer.ok) throw new PushSendFailed(reasonFor(answer.status), answer.status);

    const json = (await answer.json().catch(() => undefined)) as
      | { data?: unknown; errors?: unknown }
      | undefined;
    if (!isObject(json) || json.errors !== undefined || !isObject(json.data)) {
      throw new PushSendFailed("unavailable", answer.status);
    }
    for (const id of ids) {
      const receipt = receiptOf(json.data[id] as Receipt);
      if (receipt) into.set(id, receipt);
    }
  }

  return {
    async read(ticketIds) {
      const receipts = new Map<string, PushReceipt>();
      for (let start = 0; start < ticketIds.length; start += chunkSize) {
        await readChunk(ticketIds.slice(start, start + chunkSize), receipts);
      }
      return receipts;
    },
  };
}
