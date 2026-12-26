// The split in an owner's words, when they close a tech's job (B522): the tech by name, "you" is the
// business. The same lines as the web's Close the job. The numbers are the API's, no sums here.
// Spec: agent-os/specs/2026-12-26-0500-phone-owner-close
import {
  type Cents,
  type ClosePreview,
  formatMoney,
  hasNoSplit,
  type JobClose,
} from "@jovi/shared";
import type { MoneyLine } from "@jovi/ui";
import { t } from "../../i18n";
import { noSplitLine, paidLines, taxLines } from "./close-send";

/** Whose job an owner closes, as they saw it. */
export interface SeenTech {
  techId: string;
  name: string;
  /** The job's tax rate as they saw it (B720). */
  taxBasisPoints: number | null;
}

const money = (cents: number) => formatMoney(Math.abs(cents) as Cents);

type Shares = Pick<ClosePreview, "paidTo" | "techShareCents" | "businessShareCents" | "taxCents">;

/** Below zero a share is money paid, so the words turn around: no line ever has a minus. */
function shareLabels(techHasIt: boolean, hasBusinessParts: boolean) {
  return techHasIt
    ? ({
        tech: ["close.owner.keeps", "close.owner.paysOnTop"],
        you: ["close.owner.givesYou", "close.owner.youGive"],
      } as const)
    : ({
        tech: ["close.owner.youGive", "close.owner.givesYou"],
        // The business's share holds the parts it paid, so it is more than what the business keeps.
        you: [
          hasBusinessParts ? "close.owner.shareWithParts" : "close.youKeep",
          "close.youPayOnTop",
        ],
      } as const);
}

function shareLines(shares: Shares, hasBusinessParts: boolean, name: string): MoneyLine[] {
  const { paidTo, techShareCents, businessShareCents, taxCents = 0 } = shares;
  // The tax is in the business's side: it keeps it, or hands it over.
  const yours = businessShareCents + taxCents;
  const labels = shareLabels(paidTo === "tech", hasBusinessParts);
  return [
    {
      key: "tech",
      label: t(labels.tech[techShareCents < 0 ? 1 : 0], { name }),
      amount: money(techShareCents),
    },
    {
      key: "you",
      label: t(labels.you[yours < 0 ? 1 : 0], { name }),
      amount: money(yours),
      // Green is money that comes to you: a loss stays dark.
      ...(yours >= 0 && { look: "positive" as const }),
    },
  ];
}

export function ownerSplitWords(
  preview: ClosePreview,
  name: string,
): { lines: MoneyLine[]; note: string } {
  // The tech is an owner too (B641): nothing goes between them and the business.
  if (hasNoSplit(preview)) {
    return {
      lines: [...taxLines(preview), noSplitLine(preview)],
      note: t("close.note.none"),
    };
  }
  const { partsCents, techPartsCents, techCutCents, techPercent: percent } = preview;
  const words = { name, parts: money(techPartsCents), percent, cut: money(techCutCents) };
  const kind = techCutCents < 0 ? "loss" : "cut";
  return {
    lines: [...taxLines(preview), ...shareLines(preview, partsCents > techPartsCents, name)],
    note: t(
      techPartsCents === 0 ? `close.owner.note.${kind}` : `close.owner.note.parts_${kind}`,
      words,
    ),
  };
}

/** What the API saved: the amount, then the same two lines. */
export function ownerClosedLines({ money: saved }: JobClose, name: string): MoneyLine[] {
  if (!saved) return [];
  const paid = paidLines(saved);
  if (hasNoSplit(saved)) return [...paid, noSplitLine(saved)];
  const hasBusinessParts = saved.parts.some((part) => part.paidBy === "business");
  return [...paid, ...shareLines(saved, hasBusinessParts, name)];
}
