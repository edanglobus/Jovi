// The Edit sheet's words (B507, B620). The rules are shared with the web: customerEditAsk.
import type { CustomerEditPath, CustomerEditProblem, CustomerEditProblems } from "@jovi/shared";
import { t } from "../../i18n";

const PROBLEMS = {
  invalid: "customers.edit.invalid",
  phoneInvalid: "customers.edit.phoneInvalid",
  emailInvalid: "newJob.problem.emailInvalid",
  addressMissing: "customers.edit.addressMissing",
} as const satisfies Record<CustomerEditProblem, string>;

export type EditProblemTexts = Partial<Record<CustomerEditPath, string>>;

export const editProblemTexts = (problems: CustomerEditProblems): EditProblemTexts =>
  Object.fromEntries(
    (Object.entries(problems) as [CustomerEditPath, CustomerEditProblem][]).map(
      ([path, problem]) => [path, t(PROBLEMS[problem])],
    ),
  );

export const editFailedText = (isOffline: boolean): string =>
  t(isOffline ? "customers.edit.offline" : "customers.edit.failed");
