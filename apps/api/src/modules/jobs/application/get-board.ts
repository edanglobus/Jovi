// The owner's board for one business (B20). The database decides the lists by the business day.
import { type Board, type Cents, taxOf } from "@jovi/shared";
import { percentOf, splitQuote } from "../../ledger";
import { phoneToCall } from "./own-phone";
import type { BoardRepo, DayMoney } from "./ports";

/** What the day leaves the business (B897): done jobs as closed, open ones as the close would split them now. */
const leftOf = ({ doneCents, open }: DayMoney): number =>
  open.reduce(
    (sum, job) => sum + splitQuote({ ...job, techPercent: percentOf(job) }).businessKeepsCents,
    doneCents,
  );

/** The tax on top of the same jobs. A tech's part of it is already off in `leftOf`. */
const taxOnLeft = ({ open }: DayMoney, closed: Board["closed"]): number =>
  closed.reduce((sum, job) => sum + (job.amountCents === null ? 0 : (job.taxCents ?? 0)), 0) +
  open.reduce((sum, job) => sum + taxOf(job.priceCents as Cents, job.taxBasisPoints), 0);

/** What came in today (B923): a job whose invoice still waits is done, not paid. */
const paidOf = ({ closed, revenueCents }: Pick<Board, "closed" | "revenueCents">) => {
  const paidCents = closed
    .filter(({ isUnpaid }) => isUnpaid)
    .reduce(
      (left, { amountCents, taxCents }) => left - (amountCents ?? 0) - (taxCents ?? 0),
      revenueCents,
    );
  const taxCents = closed
    .filter(({ isUnpaid, amountCents }) => !isUnpaid && amountCents !== null)
    .reduce((sum, job) => sum + (job.taxCents ?? 0), 0);
  return { paidCents, paidBeforeTaxCents: paidCents - taxCents };
};

export const getBoard =
  ({ boards }: { boards: BoardRepo }) =>
  async (userId: string, businessId: string): Promise<Board> => {
    const { leftToday, seesPaid, totals, ...board } = await boards.read(userId, businessId);
    return {
      ...board,
      totals: {
        ...totals,
        leftCents: leftToday && leftOf(leftToday),
        leftWithTaxCents: leftToday && leftOf(leftToday) + taxOnLeft(leftToday, board.closed),
        ...(seesPaid ? paidOf(board) : { paidCents: null, paidBeforeTaxCents: null }),
      },
      needsYou: board.needsYou.map((item) =>
        item.reason === "late"
          ? { ...item, techPhone: phoneToCall(userId, item.job.techId, item.techPhone) }
          : item,
      ),
      techs: board.techs.map((tech) => ({
        ...tech,
        phone: phoneToCall(userId, tech.id, tech.phone),
      })),
    };
  };
