// Module: jobs. Create jobs, a tech's own add and its undo, address search for a new job, the owner's board and calendar, who is free for a job, the tech's own schedule, the job list and search, the owner's Jobs table, saved filter sets, change status, the tech's work view and canceled job view, the owner's job detail and a done job's money, edit, close and cancel jobs, close one as not paid and mark it paid, correct amounts (and preview a correction), the owner's percent on one job, job types (list, add, edit, archive, and their tech percent), estimates (build, send, resend, revise, and the customer's decision, by link or marked by hand), import past jobs from a file and undo it. Publishes: JobCreated, JobStatusChanged, JobClosed, EstimateSent, EstimateDecided.
// This file is the only public door into the module. Other modules import from here only.
import type { CountedMaps } from "../../integrations/maps";
import type { SpreadsheetReader } from "../../integrations/spreadsheet";
import type { Db } from "../../platform/db";
import type { Logger } from "../../platform/logger";
import type { OutboxDeliverer } from "../../platform/outbox";
import type { RateLimits } from "../../platform/rate-limit";
import { createBoardRepo } from "./adapters/db/board.repo";
import { createCalendarRepo } from "./adapters/db/calendar.repo";
import { createCanceledJobRepo } from "./adapters/db/canceled-job.repo";
import { createCorrectionPreviewRepo } from "./adapters/db/correction-preview.repo";
import { createEstimatesRepo } from "./adapters/db/estimates.repo";
import { createFreeTechsRepo } from "./adapters/db/free-techs.repo";
import { createJobCancelRepo } from "./adapters/db/job-cancel.repo";
import { closeMoneyJson, closeViewAnswer, createJobCloseRepo } from "./adapters/db/job-close.repo";
import { createJobCorrectRepo } from "./adapters/db/job-correct.repo";
import { createJobCreateCheck, createJobIdCheck } from "./adapters/db/job-create-check.repo";
import { createJobDetailRepo } from "./adapters/db/job-detail.repo";
import { createJobEditRepo } from "./adapters/db/job-edit.repo";
import { createJobHistoryRepo } from "./adapters/db/job-history.repo";
import { createJobImportsRepo } from "./adapters/db/job-imports.repo";
import { createJobMarkPaidRepo } from "./adapters/db/job-mark-paid.repo";
import { createJobMoneyRepo } from "./adapters/db/job-money.repo";
import { createJobNowRepo } from "./adapters/db/job-now.repo";
import { createJobPercentRepo } from "./adapters/db/job-percent.repo";
import { createJobPercentPreviewRepo } from "./adapters/db/job-percent-preview.repo";
import { createJobSearchRepo } from "./adapters/db/job-search.repo";
import { createJobSourceRepo } from "./adapters/db/job-source.repo";
import { createJobStatusRepo } from "./adapters/db/job-status.repo";
import { createJobTypesRepo, type JobTypesRepo } from "./adapters/db/job-types.repo";
import { createJobWorkRepo } from "./adapters/db/job-work.repo";
import { createJobsRepo, jobRow } from "./adapters/db/jobs.repo";
import { createJobsTableRepo } from "./adapters/db/jobs-table.repo";
import { createMyScheduleRepo } from "./adapters/db/my-schedule.repo";
import { createNextTimeNoteRepo } from "./adapters/db/next-time-notes.repo";
import { createOwnJobsRepo } from "./adapters/db/own-jobs.repo";
import { createPickedPlaces } from "./adapters/db/picked-places.repo";
import { createSavedFiltersRepo } from "./adapters/db/saved-filters.repo";
import { createThanksRepo } from "./adapters/db/thanks.repo";
import { createUsualAreas } from "./adapters/db/usual-area.repo";
import { mountJobRoutes } from "./adapters/http/jobs.routes";
import { createAddressFinder } from "./adapters/maps/address-finder";
import { addJobType } from "./application/add-job-type";
import { addOwnJob } from "./application/add-own-job";
import { archiveJobType } from "./application/archive-job-type";
import { cancelJob } from "./application/cancel-job";
import { closeJob } from "./application/close-job";
import { correctJobAmount, previewCorrection } from "./application/correct-amount";
import { createJob } from "./application/create-job";
import { doJobNow } from "./application/do-job-now";
import { editJob } from "./application/edit-job";
import { editJobType } from "./application/edit-job-type";
import {
  createEstimate,
  decideEstimate,
  decideEstimateByHand,
  editEstimate,
  getEstimate,
  getJobEstimate,
  resendEstimate,
  reviseEstimate,
  sendEstimate,
} from "./application/estimates";
import { getBoard } from "./application/get-board";
import { getCalendar } from "./application/get-calendar";
import { getCanceledJob } from "./application/get-canceled-job";
import { getFreeTechs } from "./application/get-free-techs";
import { getJobDetail } from "./application/get-job-detail";
import { getJobHistory } from "./application/get-job-history";
import { getJobMoney } from "./application/get-job-money";
import { getMySchedule } from "./application/get-my-schedule";
import { getWork } from "./application/get-work";
import {
  checkJobImport,
  importJobs,
  listJobImports,
  undoJobImport,
} from "./application/import-jobs";
import { listJobTypePercents } from "./application/list-job-type-percents";
import { markJobPaid } from "./application/mark-paid";
import { moveStatus } from "./application/move-status";
import { createNearPoint } from "./application/near-point";
import { placeLookup } from "./application/place-lookup";
import { previewJobPercent } from "./application/preview-job-percent";
import { removeNextTimeNote } from "./application/remove-next-time-note";
import { resolveAddress } from "./application/resolve-address";
import { listSavedFilters, saveFilters } from "./application/saved-filters";
import { searchJobs } from "./application/search-jobs";
import { searchJobsTable } from "./application/search-jobs-table";
import { setJobPercent } from "./application/set-job-percent";
import { setJobSource } from "./application/set-job-source";
import { setJobTypePercent } from "./application/set-job-type-percent";
import { suggestAddresses } from "./application/suggest-addresses";
import { giveThanks, listMyThanks, markThanksSeen } from "./application/thanks";
import { undoOwnJob } from "./application/undo-own-job";
import { partsAboveAmount } from "./domain/close-rules";

export { openMoneyOf, openMoneyRow } from "./adapters/db/open-money";
export type { CloseMoney, CloseView, OpenMoney } from "./application/ports";
export type { JobTypesRepo };
export { closeMoneyJson, closeViewAnswer, jobRow, mountJobRoutes, partsAboveAmount };

export function createJobsModule(deps: {
  db: Db;
  maps: CountedMaps;
  outbox: Pick<OutboxDeliverer, "deliverDue">;
  logger: Pick<Logger, "warn" | "error">;
  /** The address lookup (B178) and estimate email (B517) limits, shared by every API instance. */
  rateLimits: RateLimits;
  /** Reads the files of past jobs (B855). */
  files: SpreadsheetReader;
}) {
  const addresses = createAddressFinder(deps.maps);
  const rights = createJobCreateCheck(deps.db);
  const savedFilters = createSavedFiltersRepo(deps.db);
  const jobs = createJobsRepo(deps.db, deps.logger);
  const picks = createPickedPlaces(deps.db);
  const places = placeLookup({
    addresses,
    rights,
    jobIds: createJobIdCheck(deps.db),
    picks,
    logger: deps.logger,
  });
  const ownJobs = createOwnJobsRepo(deps.db);
  const jobTypes = createJobTypesRepo(deps.db);
  const imports = createJobImportsRepo(deps.db);
  const thanks = createThanksRepo(deps.db);
  const estimates = createEstimatesRepo(deps.db, deps.rateLimits);
  return {
    jobTypes,
    addJobType: addJobType({ jobTypes }),
    editJobType: editJobType({ jobTypes }),
    archiveJobType: archiveJobType({ jobTypes }),
    listJobTypePercents: listJobTypePercents({ jobTypes }),
    setJobTypePercent: setJobTypePercent({ jobTypes }),
    createJob: createJob({ jobs, places }),
    addOwnJob: addOwnJob({ jobs, ownJobs, places }),
    undoOwnJob: undoOwnJob({ ownJobs }),
    editJob: editJob({ jobs, edits: createJobEditRepo(deps.db), outbox: deps.outbox, places }),
    doJobNow: doJobNow({ jobs: createJobNowRepo(deps.db), outbox: deps.outbox }),
    checkJobImport: checkJobImport({ files: deps.files, imports }),
    importJobs: importJobs({ files: deps.files, imports }),
    listJobImports: listJobImports({ imports }),
    undoJobImport: undoJobImport({ imports }),
    moveStatus: moveStatus({ statuses: createJobStatusRepo(deps.db) }),
    closeJob: closeJob({ closes: createJobCloseRepo(deps.db, deps.logger), outbox: deps.outbox }),
    markJobPaid: markJobPaid({ marks: createJobMarkPaidRepo(deps.db) }),
    correctJobAmount: correctJobAmount({ corrections: createJobCorrectRepo(deps.db) }),
    previewCorrection: previewCorrection({ previews: createCorrectionPreviewRepo(deps.db) }),
    cancelJob: cancelJob({ cancels: createJobCancelRepo(deps.db), outbox: deps.outbox }),
    setJobPercent: setJobPercent({ percents: createJobPercentRepo(deps.db) }),
    previewJobPercent: previewJobPercent({ previews: createJobPercentPreviewRepo(deps.db) }),
    removeNextTimeNote: removeNextTimeNote({ notes: createNextTimeNoteRepo(deps.db) }),
    setJobSource: setJobSource({ sources: createJobSourceRepo(deps.db) }),
    giveThanks: giveThanks({ thanks }),
    listMyThanks: listMyThanks({ thanks }),
    markThanksSeen: markThanksSeen({ thanks }),
    getWork: getWork({ works: createJobWorkRepo(deps.db) }),
    getCanceledJob: getCanceledJob({ canceled: createCanceledJobRepo(deps.db) }),
    getJobDetail: getJobDetail({ details: createJobDetailRepo(deps.db) }),
    getJobHistory: getJobHistory({ histories: createJobHistoryRepo(deps.db) }),
    getJobMoney: getJobMoney({ moneys: createJobMoneyRepo(deps.db) }),
    getBoard: getBoard({ boards: createBoardRepo(deps.db) }),
    getCalendar: getCalendar({ calendars: createCalendarRepo(deps.db) }),
    getFreeTechs: getFreeTechs({ freeTechs: createFreeTechsRepo(deps.db) }),
    getMySchedule: getMySchedule({ schedules: createMyScheduleRepo(deps.db) }),
    searchJobs: searchJobs({ searches: createJobSearchRepo(deps.db) }),
    searchJobsTable: searchJobsTable({ tables: createJobsTableRepo(deps.db) }),
    listSavedFilters: listSavedFilters({ savedFilters }),
    saveFilters: saveFilters({ savedFilters }),
    suggestAddresses: suggestAddresses({
      addresses,
      rights,
      nearPoint: createNearPoint({ addresses, areas: createUsualAreas(deps.db) }),
    }),
    resolveAddress: resolveAddress({ addresses, rights, picks, logger: deps.logger }),
    createEstimate: createEstimate({ estimates }),
    getJobEstimate: getJobEstimate({ estimates }),
    getEstimate: getEstimate({ estimates }),
    editEstimate: editEstimate({ estimates }),
    sendEstimate: sendEstimate({ estimates, outbox: deps.outbox }),
    resendEstimate: resendEstimate({ estimates, outbox: deps.outbox }),
    reviseEstimate: reviseEstimate({ estimates }),
    decideEstimateByHand: decideEstimateByHand({ estimates, outbox: deps.outbox }),
    /** For the approve page (B333): the customer's decision, with no caller. */
    decideEstimate: decideEstimate({ estimates, outbox: deps.outbox }),
    rateLimits: deps.rateLimits,
  };
}
