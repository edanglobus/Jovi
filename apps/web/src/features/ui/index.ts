// Web components (the web's counterpart of @jovi/ui), named like the Figma library, plus the
// page state helpers. Shell and every web page take them from here.
import "./ui.css";

// Typed money: moved down to shared for the estimate form (B334).
export { centsOfText } from "@jovi/shared";
export { Icon, type IconName } from "@jovi/ui/web";
export { AddressField, type AddressPick } from "./AddressField";
// Calendar and job drawer assign (B263): moved down from both features.
export {
  assignErrorReason,
  type BusyText,
  busySelfText,
  busyText,
  dayHourLabels,
  dayName,
  type FailureView,
  failureView,
  hourLabel,
  isNetworkFailure,
  mainButton,
  rangeText,
  shortTime,
  type TechRow,
  techRow,
  techRows,
  timeLabel,
  timeText,
} from "./assign";
export { Banner, type BannerType, OfflineBanner } from "./Banner";
export { type Action, Button, type ButtonVariant, buttonStyle, offStyle } from "./Button";
export { Breadcrumb, JobBreadcrumb } from "./breadcrumb";
export { firstBusinessWith, viewAllBusiness } from "./business";
// Moved down from jobs for every owner table (B105 customers).
export { browserTimeZone, readBusinessDay, useBusinessDay, type ZoneState } from "./business-day";
// Setup and Settings (B322): the checks and the steps of a logo.
export { fileProblem, fileSize, type LogoSent, sendBusinessLogo } from "./business-logo";
// The job, customer and tech panels (B469): moved down from jobs.
export { ContactLinks, contactLinks, mapItems } from "./ContactLinks";
// The form an estimate and an invoice share (B562): moved down from estimates.
export { CustomerCard } from "./CustomerCard";
// Correction pieces the job and questions drawers share (B241): moved down from jobs.
export {
  changeText,
  correctionCents,
  correctionErrorText,
  priceAndTax,
  readCorrectionPreview,
  saveCorrection,
  withTax,
} from "./correction";
export { customerEmailQuery } from "./customer-email";
export { DayField, TimeField, timeOptions } from "./DayTimeFields";
// My account downloads a file too (B324): moved down from insights. Signed links: from notifications (B336).
export { downloadFile, downloadLink } from "./download";
export { EmptyState } from "./EmptyState";
export { ErrorState } from "./ErrorState";
export { waitTime } from "./email-wait";
export { FooterLine, OffReason } from "./FooterLine";
export { InviteBody } from "./InviteBody";
// Team and setup's invite step (B290, B479): one form with its checks, words and calls.
export {
  checkInvite,
  EMPTY_INVITE,
  type InviteForm,
  inviteDay,
  inviteErrorText,
  inviteGoneText,
  inviteMessage,
  isRefused,
  messageText,
  readSplit,
  sendInvite,
  splitQuery,
} from "./invite";
// Setup and Settings, Job types (B475, B322): the words of the shared checks and save.
export { FAILURE_WORDS, lineText, usualPrice } from "./job-type";
// This month drill (B266): the /jobs URL shape This month makes and the jobs page reads.
export {
  type DrillNames,
  drillKey,
  drillMonthName,
  drillValueName,
  ESTIMATES_WAITING_HREF,
  hourName,
  type JobsDrill,
  jobHref,
  jobsDrillHref,
  jobsDrillSearch,
  UNPAID_JOBS_HREF,
} from "./jobs-drill";
export { ListTools } from "./ListTools";
export { LoadingState } from "./LoadingState";
export { LogoTile } from "./LogoTile";
export * from "./layout";
export { AppLink, type LinkComponent, type LinkProps, LinkProvider, RouterLink } from "./link";
export { moneySettleHref } from "./money-link";
// Range words (B310).
export { priceRangeText } from "./money-text";
export { myBusinessesQuery } from "./my-businesses";
export { myLoginQuery } from "./my-login";
// New owner home (B286): a page opens the shell's New job drawer.
export {
  type NewJobCustomer,
  NewJobOpener,
  type NewJobSlot,
  type OpenNewJob,
  useOpenNewJob,
} from "./new-job-opener";
export { listenOnline, useOnline } from "./online";
export { PageHeader } from "./PageHeader";
export { PageSearch } from "./PageSearch";
// The checks over the job and Assign panels (B549), and where the focus goes after one.
export { PanelCheck, type PanelCheckProps } from "./PanelCheck";
// Job drawer tech share (B260): the stepper moved down from team.
export { PercentStepper } from "./PercentStepper";
export { PILL_TONES, Pill, type PillTone, statusColor } from "./Pill";
export { PricedItems, TaxAndNote } from "./PricedFields";
export {
  type DraftState,
  OptionLine,
  OptionLines,
  PricedPage,
  SendBar,
  TaxAndNoteLines,
  WhereToSend,
} from "./PricedPage";
export { pageBusiness } from "./page-business";
export { heldState, type PageState, pageState, type QueryView, showsData } from "./page-state";
export { PageToolbar } from "./page-toolbar";
export { payWays } from "./pay-ways";
export { stepPercent } from "./percent-step";
// Team (B103): moved down from customers.
export { phoneText } from "./phone";
export {
  centsText,
  itemLabels,
  owedText,
  pricedProblemText,
  pricedTotals,
  savedRows,
} from "./priced";
export { ReceiptPreview } from "./ReceiptPreview";
export { ShareChoices } from "./ShareChoices";
// Settings and setup (B472): the default tech share's field and its example job.
export { ShareField, ShareStep } from "./ShareInput";
// The estimate and the invoice page (B336): moved down from estimates.
export { SideCard } from "./SideCard";
export { SEARCH_DEBOUNCE_MS, SEARCH_MIN_LENGTH, searchText } from "./search";
export { loadMessagePlace, Messages, type Sent, useSay, useSentMessage } from "./sent-message";
// Job drawer tech share (B296): the choice and its save body.
export { percentBody, type ShareChoice } from "./share-choice";
export {
  CELL_MAX_WIDTH,
  cardStyle,
  drawerCard,
  drawerCardTitle,
  muted,
  oneLine,
  text,
} from "./styles";
// Team invite (B103): the web's first form field.
export { TextField } from "./TextField";
export { taxRateQuery, taxRateReadQuery } from "./tax-rate";
export { EXAMPLE_WORDS, exampleShares } from "./tech-share";
export { daysOffText, offThroughText, useTimeOff } from "./time-off";
export { ConflictBanner, LeaveCheck } from "./Unsaved";
export { useActionKeys } from "./use-action-keys";
export { useCopy } from "./use-copy";
export { useDebouncedSearch } from "./use-debounced-search";
// The correction preview's debounce, moved down from jobs (B241).
export { useEmailField } from "./use-email-field";
export { useFieldFocus } from "./use-field-focus";
export { type InviteView, useInvite } from "./use-invite";
export { useLeaveCheck } from "./use-leave-check";
export { useNarrowWindow, usePhoneWindow, useTallWindow } from "./use-narrow-window";
export { msToNextMinute, useNow } from "./use-now";
export { useOneAction } from "./use-one-action";
export { useOpenerFocus } from "./use-opener-focus";
// Customers and Team (B469): back to the row after a job in the same panel.
export { useReturnFocus } from "./use-return-focus";
// The estimate and the invoice form (B562).
export { useSavesItself } from "./use-saves-itself";
export { useSettled } from "./use-settled";
export { useTypedForm } from "./use-typed-form";
export { useVisible } from "./use-visible";
// After a refused read (B566): what the query client can't drop.
export { useUnlessRefused, useWasRefused, withDay } from "./use-was-refused";
export { WaitingEmail } from "./WaitingEmail";
