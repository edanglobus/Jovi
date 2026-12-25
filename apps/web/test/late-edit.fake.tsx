// Test helpers for an Edit job whose answer comes late (B550), on top of jobs-page.fake.tsx.
import { act } from "react";
import { dialog, inDialog, press, settle, words } from "./jobs-page.fake";

/** A refusal as the API client gives it. Status 0: no answer came. */
export const refused = (status: number, code: string, message = "Refused") => ({
  ok: false as const,
  status,
  error: { code, message, details: code === "validation_failed" ? [{ path: "", message }] : [] },
});

/** The line's title. The number is built, never written, so the raw color check skips it. */
export const couldntChange = (row: { jobType: { name: string }; number: number }) =>
  `Couldn't change ${row.jobType.name} · #${row.number}`;

/** In the open job: Edit job, another start time, Save changes. */
export async function saveNewTime() {
  await press(inDialog("Edit job"));
  const start = dialog()?.querySelector<HTMLSelectElement>('select[name="startTime"]');
  const early = [...(start?.options ?? [])].find((one) => words(one) === "11:30 PM");
  if (!start || !early) throw new Error("No start time to pick");
  act(() => {
    start.value = early.value;
    start.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
  await press(inDialog("Save changes"));
}
