// The jobs table's API calls through the web's typed client. A failure throws its error code.
import {
  assignJob,
  type CallInput,
  type CloseBody,
  cancelJob,
  closeJob,
  editJob,
  getCalendar,
  getFreeTechs,
  getJobClosePhoto,
  getJobDetail,
  getJobMoney,
  giveThanks,
  HELD_READ_MS,
  type JobsTablePage,
  type JobsTableSearch,
  type LeadSource,
  listJobTypes,
  listMembers,
  type MovableStatus,
  markJobPaid,
  moveJobStatus,
  type PreviewBody,
  previewJobClose,
  previewJobPercent,
  removeNextTimeNote,
  searchJobsTable,
  sendOffers,
  sendReceipt,
  setJobPercent,
  setJobSource,
  takeBackJob,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";
import { personName } from "../../i18n";
import { cancelInput } from "./cancel";

/** One page of the table (POST, so the search text stays out of URLs and logs). */
export const readJobs = async (body: JobsTableSearch) =>
  valueOrThrow(await getApi().call(searchJobsTable, { body }));

/** The most rows one page may have. */
const FIND_ROWS_LIMIT = 100;
/** A job not on these pages is not found: a wide match must not read the whole table. */
const FIND_PAGES_LIMIT = 10;

/** What finds one job's row: its number, or the time it starts in. */
export type JobRowFilter = { number: number } | Required<Pick<JobsTableSearch, "from" | "to">>;

/**
 * One job's row (B438); null when it is no longer there. Other jobs may match too (a number is also in
 * a phone or an address), so it reads on until it finds the job or the pages end (B699). `signal`: its
 * query's, so a closed panel asks no next page.
 */
export async function findJobRow(
  businessId: string,
  jobId: string,
  by: JobRowFilter,
  signal: AbortSignal,
) {
  const filter = "number" in by ? { q: `#${by.number}` } : by;
  let cursor: string | null = null;
  for (let page = 0; page < FIND_PAGES_LIMIT; page += 1) {
    signal.throwIfAborted();
    const found: JobsTablePage = await readJobs({
      businessId,
      ...filter,
      limit: FIND_ROWS_LIMIT,
      ...(cursor !== null && { cursor }),
    });
    const row = found.items.find((one) => one.id === jobId);
    if (row) return row;
    cursor = found.nextCursor;
    if (cursor === null) break;
  }
  return null;
}

/** The business's live job types: the drill chip names its job type (B266). */
export const readJobTypes = async (businessId: string) =>
  valueOrThrow(await getApi().call(listJobTypes, { query: { businessId } })).jobTypes;

/** Job types rarely change, so they are held 5 minutes (B179). */
export const jobTypesQuery = (businessId: string) => ({
  queryKey: ["jobs", "types", businessId] as const,
  queryFn: () => readJobTypes(businessId),
  staleTime: HELD_READ_MS,
});

/** One job as the owner sees it: contact (with customer.view) and timeline (B157). */
export const readJobDetail = async (businessId: string, jobId: string) =>
  valueOrThrow(await getApi().call(getJobDetail, { params: { jobId }, query: { businessId } })).job;

/** A done job's saved money: an open job the list has dropped has no amount of its own (B321). */
export const readJobMoney = async (businessId: string, jobId: string) =>
  valueOrThrow(await getApi().call(getJobMoney, { params: { jobId }, query: { businessId } }))
    .money;

/** Read again each time: a correction changes it. */
export const jobMoneyQuery = (businessId: string | null, jobId: string | null) =>
  ({
    queryKey: ["jobs", "money", businessId, jobId],
    queryFn: () => readJobMoney(businessId as string, jobId as string),
    staleTime: 0,
    gcTime: 0,
  }) as const;

// Moved down to features/ui (B241); kept here so the job drawer's imports stay.
export { readCorrectionPreview, saveCorrection } from "../ui";

/** Resend to (B297): offers the job to the picked techs; one holding an open offer gets it
 * again, once per key. The answer as is, so a 400 keeps its `techIds.<n>` details. */
export const resendTo = (
  businessId: string,
  jobId: string,
  techIds: string[],
  idempotencyKey: string,
) =>
  getApi().call(sendOffers, { params: { jobId }, body: { businessId, techIds }, idempotencyKey });

/** Asks the techs picked in a line (B944); one who takes no jobs then is left out. */
export const askSeveral = async (
  businessId: string,
  jobId: string,
  techIds: string[],
  idempotencyKey: string,
) =>
  valueOrThrow(
    await getApi().call(sendOffers, {
      params: { jobId },
      body: { businessId, techIds, only: "taking_offers" },
      idempotencyKey,
    }),
  );

/** Who is free for the job's time (Choose a tech, B255). The API names an erased person "". */
export const readFreeTechs = async (businessId: string, jobId: string) => {
  const free = valueOrThrow(
    await getApi().call(getFreeTechs, { params: { jobId }, query: { businessId } }),
  );
  return { ...free, techs: free.techs.map((tech) => ({ ...tech, name: personName(tech.name) })) };
};

/** Gives a job not taken yet to the tech, no accept step (F2). `allowOverlap` only after Tech busy. */
export const assignTech = async (
  businessId: string,
  jobId: string,
  techId: string,
  allowOverlap: boolean,
) =>
  valueOrThrow(
    await getApi().call(assignJob, {
      params: { jobId },
      body: allowOverlap ? { businessId, techId, allowOverlap } : { businessId, techId },
    }),
  );

/** Moves a job a tech holds to another tech, or to nobody (`techId` null) (B789). */
export const moveJob = async (
  businessId: string,
  jobId: string,
  techId: string | null,
  allowOverlap: boolean,
) =>
  valueOrThrow(
    await getApi().call(takeBackJob, {
      params: { jobId },
      body: { businessId, allowOverlap, ...(techId !== null && { techId }) },
    }),
  );

/** Cancels a job with its reason (B227); the API decides if it may and who is told. */
export const cancelTheJob = async (businessId: string, jobId: string, reason: string) =>
  valueOrThrow(await getApi().call(cancelJob, cancelInput(businessId, jobId, reason)));

/** The split a close would make (B321). Writes nothing. */
export const askClosePreview = (jobId: string, body: PreviewBody) =>
  getApi().call(previewJobClose, { params: { jobId }, body });

/** Closes the job as done (B321): the same key and body again closes once. */
export const closeTheJob = (jobId: string, body: CloseBody, idempotencyKey: string) =>
  getApi().call(closeJob, { params: { jobId }, body, idempotencyKey });

/** The customer paid a job closed as not paid (B933). */
export const sendJobPaid = async (
  jobId: string,
  body: CallInput<typeof markJobPaid>["body"],
  idempotencyKey: string,
) => valueOrThrow(await getApi().call(markJobPaid, { params: { jobId }, body, idempotencyKey }));

/** An open job's tech share (B296): the saved job percent and what it follows. Writes nothing. */
export const readJobShare = async (businessId: string, jobId: string) =>
  valueOrThrow(await getApi().call(previewJobPercent, { params: { jobId }, query: { businessId } }))
    .preview;

/** The business's team: who has the job may be its owner (B690). */
export const readJobTeam = async (businessId: string) =>
  valueOrThrow(await getApi().call(listMembers, { query: { businessId } })).members;

/** Saves the job's percent, or null to follow the default (B65). A PUT sent again answers the same. */
export const saveJobShare = async (businessId: string, jobId: string, jobPercent: number | null) =>
  valueOrThrow(
    await getApi().call(setJobPercent, { params: { jobId }, body: { businessId, jobPercent } }),
  );

/** Edit job (B273): only the fields sent change. The answer as is, so a 409 keeps its busy job
 * ids and a 400 its field paths. */
export const editTheJob = (jobId: string, body: CallInput<typeof editJob>["body"]) =>
  getApi().call(editJob, { params: { jobId }, body });

/** Emails the customer the receipt of a done job (B717); a typed address is saved on them first. */
export const sendTheReceipt = async (
  businessId: string,
  jobId: string,
  customerEmail: string | null,
  idempotencyKey: string,
) =>
  valueOrThrow(
    await getApi().call(sendReceipt, {
      params: { jobId },
      body: customerEmail === null ? { businessId } : { businessId, customerEmail },
      idempotencyKey,
    }),
  ).receipt;

/** Where the customer came from, in any state of the job (B1050); null clears it. */
export async function saveSource(businessId: string, jobId: string, leadSource: LeadSource | null) {
  valueOrThrow(
    await getApi().call(setJobSource, { params: { jobId }, body: { businessId, leadSource } }),
  );
}

/** "Nice work" to the tech of a done job (B867); null: without own words. */
export async function thankTech(businessId: string, jobId: string, text: string | null) {
  valueOrThrow(
    await getApi().call(giveThanks, {
      params: { jobId },
      body: { businessId, ...(text !== null && { text }) },
    }),
  );
}

/** Takes a note for next time away (B866). Gone already counts as removed. */
export async function removeNote(businessId: string, noteId: string): Promise<void> {
  const answer = await getApi().call(removeNextTimeNote, {
    params: { noteId },
    query: { businessId },
  });
  if (!answer.ok && answer.error.code !== "not_found") valueOrThrow(answer);
}

/** One business day of the calendar: Tech busy names the busy job (B273). */
export const readCalendarDay = async (businessId: string, day: string) =>
  valueOrThrow(await getApi().call(getCalendar, { query: { businessId, from: day, days: 1 } }));

/** B314: a done job's close photo with a new signed link each call; null when it has none. */
export const readClosePhoto = async (businessId: string, jobId: string) =>
  valueOrThrow(await getApi().call(getJobClosePhoto, { params: { jobId }, query: { businessId } }))
    .photo;

/** On the way or arrived, on the person's own job. `techId`: the tech the row showed. */
export const sendOwnStep = async (
  jobId: string,
  body: { businessId: string; status: MovableStatus; techId: string | undefined },
) => valueOrThrow(await getApi().call(moveJobStatus, { params: { jobId }, body }));
