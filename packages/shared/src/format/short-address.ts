// An address for a list row. Spec: agent-os/specs/2026-12-27-1930-calendar-and-jobs

/** "14 Park Row, Springfield": without the state and zip at the end, which every job in town shares. */
export function shortAddress(address: string): string {
  const parts = address.split(",").map((part) => part.trim());
  const last = parts.at(-1) ?? "";
  return parts.length > 2 && /^[A-Z]{2}(\s+\d{5}(-\d{4})?)?$/.test(last)
    ? parts.slice(0, -1).join(", ")
    : address;
}
