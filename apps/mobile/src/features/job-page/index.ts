// Door of the job-page feature (B902, B903): what the owner's open job, a closed job and the tech's job share in the new
// look: the frame with its big buttons and tabs, the step line, History and the words of a time.
export { FactsToCopy } from "./components/FactsToCopy";
export { JobFrame, type JobTab } from "./components/JobFrame";
export type { JobAction } from "./components/JobMenu";
export { useContactFacts } from "./hooks/use-contact-facts";
export { useContactTiles } from "./hooks/use-contact-tiles";
export {
  historyEvents,
  isSameDay,
  jobLine,
  type StepTime,
  stepTimes,
  timeOrDay,
  whenWords,
  type Zone,
} from "./words";
