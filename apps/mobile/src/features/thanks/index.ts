// Door of the thanks feature (B867): the owner's card on a done job, and the tech's on Today. The owner's is
// required only when there is one to show, so a page tested in node can import this door.
import type { JobDetail } from "@jovi/shared";
import { createElement } from "react";
import type * as Card from "./components/ThanksCard";

export { MyThanks } from "./components/MyThanks";

type Place = { businessId: string; job: JobDetail; timeZone: string };

export function ThanksCard({ businessId, job, timeZone }: Place) {
  const { id: jobId, techName, thanks } = job;
  if (!thanks) return null;
  const { ThanksCard: card } = require("./components/ThanksCard") as typeof Card;
  return createElement(card, { businessId, jobId, techName, thanks, timeZone });
}
