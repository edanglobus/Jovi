// The parts the Login & security edit forms share (B278): fields that keep what was typed, one
// save at a time, and an API answer turned into a field error or one message. Plain TS so the
// steps are tested in node. What was typed lives in this object only: never in route params,
// storage or logs.
import type { ApiResult } from "@jovi/shared";
import type { TextKey } from "../../i18n";
import { t } from "../../i18n";

export interface EditFieldView<K extends string = string> {
  key: K;
  label: string;
  value: string;
  marked: boolean;
  error: string | null;
  hint: string | null;
}

export interface EditButton {
  label: string;
  sending: boolean;
}

/** The message for an answer no field owns; every one keeps what was typed. */
export function editMessageKey(code: string): TextKey {
  if (code === "service_unavailable") return "me.login.edit.offline";
  if (code === "rate_limited") return "me.login.edit.limited";
  if (code === "resend_too_soon") return "me.login.edit.tooSoon";
  return "me.login.edit.failed";
}

/** A call that throws (a bug, not an answer) reads as a plain failure; only its name is logged. */
export async function callSafely<T>(call: () => Promise<ApiResult<T>>): Promise<ApiResult<T>> {
  try {
    return await call();
  } catch (error) {
    console.warn("login edit failed", error instanceof Error ? error.name : "unknown");
    return { ok: false, error: { code: "internal_error", message: "" } };
  }
}

/** Values, marks and the message of one form, and who to tell when they change. */
export function createEditState<K extends string>(
  fields: Record<K, { label: TextKey; hint?: TextKey }>,
  start: Record<K, string>,
) {
  const values = { ...start };
  let errors: Partial<Record<K, string>> = {};
  let message: string | null = null;
  let sending = false;
  const listeners = new Set<() => void>();

  return {
    values,
    isSending: () => sending,
    setSending(next: boolean) {
      sending = next;
      this.changed();
    },
    fieldViews(): EditFieldView<K>[] {
      return (Object.keys(fields) as K[]).map((key) => ({
        key,
        label: t(fields[key].label),
        value: values[key],
        marked: errors[key] !== undefined,
        error: errors[key] ?? null,
        hint: fields[key].hint ? t(fields[key].hint) : null,
      }));
    },
    message: () => message,
    /** Marks each empty field; true when none is. */
    filled(keys: K[], isEmpty: (value: string) => boolean = (value) => value === ""): boolean {
      const empty = keys.filter((key) => isEmpty(values[key]));
      for (const key of empty) errors[key] = t("me.login.edit.required");
      if (empty.length) this.changed();
      return empty.length === 0;
    },
    mark(key: K, text: TextKey) {
      errors[key] = t(text);
    },
    say(code: string) {
      message = t(editMessageKey(code));
    },
    clear() {
      errors = {};
      message = null;
    },
    change(key: K, value: string) {
      values[key] = value;
      delete errors[key];
      message = null;
      this.changed();
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    changed() {
      for (const listener of listeners) listener();
    },
  };
}
