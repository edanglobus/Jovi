// Shape rules for baseline.json. Phone numbers need a real phone: a number with the device and
// build it came from, or null with how: "manual" until someone measures it. Never guessed.

const named = (text) => typeof text === "string" && text.trim() !== "";

/** Is this a valid phone.coldStartMs or phone.jobListFps entry? */
export function isPhoneMetric(entry) {
  if (!entry || typeof entry !== "object") return false;
  if (entry.value === null) return entry.how === "manual";
  return Number.isFinite(entry.value) && named(entry.device) && named(entry.build);
}

/** A not-yet-measured phone value. */
export const manualPhoneMetric = () => ({ value: null, how: "manual" });
