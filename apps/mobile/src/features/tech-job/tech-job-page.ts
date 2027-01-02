// The words of the tech's job page in the new look (B903, design/v4/servlex-look 9-tech). Where to go is the title.
import { type Cents, type JobWork, lineMark, saidLength, typedPhone } from "@jovi/shared";
import type { FactRow } from "@jovi/ui";
import { t } from "../../i18n";
import { whenWords, type Zone } from "../job-page";
import { lengthText } from "../job-time";
import { commas, moneyText } from "../job-words";
import { type JobDetailRow, jobDetailRows } from "./job-details";
import { phoneZone } from "./when";

/** "14 Park Row", and "Springfield, NJ 07081" under it. */
export function placeOf(address: string): { title: string; rest: string | undefined } {
  const [street = "", ...rest] = address.split(",");
  const under = rest.join(",").trim();
  const mark = lineMark(address);
  return street.trim() === "" || under === ""
    ? { title: `${mark}${address}`, rest: undefined }
    : { title: `${mark}${street.trim()}`, rest: `${mark}${under}` };
}

/** The money rows of `jobDetailRows`: they stand with the facts, the others are what to know before going in. */
const MONEY = new Set(["price", "tax"]);

export const beforeRows = (work: JobWork): JobDetailRow[] =>
  jobDetailRows(work, phoneZone()).filter(({ key }) => !MONEY.has(key));

/** `keeps`: what the tech keeps of the price told; null when there is nothing to say. */
export function techFacts(work: JobWork, zone: Zone, keeps: Cents | null): FactRow[] {
  const { job, jobType, customer } = work;
  const { quotedPriceCents: price } = job;
  const said = saidLength(job.durationMinutes, jobType.durationMinutes);
  const tax = jobDetailRows(work, phoneZone()).find(({ key }) => key === "tax");
  return [
    {
      key: "job",
      label: t("jobPage.job"),
      value: job.urgent ? t("jobPage.urgent", { job: jobType.name }) : jobType.name,
    },
    {
      key: "price",
      label: t("jobPage.price"),
      value: price === null ? t("jobPage.noPrice") : moneyText(price),
    },
    ...(tax ? [{ key: "tax", label: tax.label, value: tax.value }] : []),
    ...(keeps === null
      ? []
      : [{ key: "keeps", label: t("close.youKeep"), value: moneyText(keeps), isMine: true }]),
    {
      key: "customer",
      label: t("jobPage.customer"),
      value:
        customer.name || (customer.phone && typedPhone(customer.phone)) || t("customers.noName"),
    },
    ...(job.scheduledAt === null
      ? []
      : [
          {
            key: "time",
            label: t("jobPage.time"),
            value: commas([
              whenWords(job.scheduledAt, zone),
              said === null ? null : t("jobPage.about", { length: lengthText(said) }),
            ]),
          },
        ]),
  ];
}
