// Jobs feature: the owner's jobs table with search, filters and the job drawer on the web (B101).
// The calendar says a status, a time and a button in the same words (B504): `headStatus`, `spanText`,
// `spanSince`, `callTech`, `originalText`.
// Any page can open a job in its own panel (B469): `useJobPanel`, `JobPanel` and `LateAssigns`.
// The calendar and Today find the row of the job they open.
export { findJobRow, type JobRowFilter } from "./api";
export { anywayLabel } from "./assign";
export { type CloseRights, closeShown } from "./close";
// A row of Today gives its job to a tech as a row of Jobs does (B904, B910).
export { GiveCheck } from "./components/GiveCheck";
export { JobPanel } from "./components/JobPanel";
export { LateAssigns } from "./components/LateAssigns";
export { MarkJobPaid } from "./components/MarkJobPaid";
export { TechBusyDialog, type TechBusyProps } from "./components/TechBusyDialog";
export { TechPick } from "./components/TechPick";
export { jobsSearch } from "./drill";
export { type AskTechs, useAskTechs } from "./hooks/use-ask-techs";
export { jobRowId, useFocusOnMoved } from "./hooks/use-focus-on-moved";
export { type GiveJob, type Given, type GiveTo, useGiveJob } from "./hooks/use-give-job";
export { isRefused } from "./hooks/use-job-detail";
export { type JobPanelView, useJobPanel } from "./hooks/use-job-panel";
// The calendar's and Today's assigns that failed late (B470), for `LateAssigns`.
export { type LateAssign, useLateAssigns } from "./hooks/use-late-assigns";
export { type LateFailure, lateOnce } from "./hooks/use-late-failures";
// Mark paid of a job closed as not paid (B933), from Jobs to settle.
export { type MarkJobPaidView, useMarkJobPaid } from "./hooks/use-mark-job-paid";
export { useOwnStep } from "./hooks/use-own-step";
export { jobTitle, originalText } from "./jobs";
export { stepCell } from "./list-look";
export type { UnpaidJob } from "./mark-paid";
export { JobsPage } from "./pages/jobs-page";
export { callTech, headStatus, spanSince, spanText } from "./table";
// Team says where each tech is as Today does (B915).
export { lateJobOf, lateLine, type TechNow, techLine, techsNow } from "./tech-now";
