// What a person reads under a field the contract refused, where the schema has no words of its own.
import type { z } from "zod";
import { type Cents, formatMoney } from "../money";

type Issue = Parameters<z.core.$ZodErrorMap>[0];

/** A limit in the field's own unit: the name says it, as `quotedPriceCents` or `taxBasisPoints`. */
function inUnit(limit: number | bigint, path: Issue["path"]): string {
  const name = String(path?.at(-1) ?? "");
  if (/cents$/i.test(name)) {
    return formatMoney(Number(limit) as Cents, "en-US", "USD", { trimZeroCents: true });
  }
  if (/basisPoints$/i.test(name)) return `${Number(limit) / 100}%`;
  return limit.toLocaleString("en-US");
}

/** Simple words for a refused value, so no one reads "expected number to be <=10000000". */
export const plainProblem: z.core.$ZodErrorMap = (issue) => {
  if (issue.code === "too_big") {
    const most = inUnit(issue.maximum, issue.path);
    if (issue.origin === "string") return `Too long. Use up to ${most} characters.`;
    return issue.origin === "array" ? `Choose up to ${most}.` : `Use up to ${most}.`;
  }
  if (issue.code === "too_small") {
    const least = inUnit(issue.minimum, issue.path);
    if (issue.origin !== "string") return `Use at least ${least}.`;
    return issue.minimum === 1 ? "Fill this in." : `Too short. Use at least ${least} characters.`;
  }
  if (issue.code !== "invalid_format") return "Check this.";
  const { format } = issue;
  return format === "email" ? "Enter an email like name@example.com." : "Check this.";
};
