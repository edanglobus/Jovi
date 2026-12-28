// The owner's board for one business (B20). The database decides the lists by the business day.
import type { Board } from "@jovi/shared";
import { percentOf, splitQuote } from "../../ledger";
import { phoneToCall } from "./own-phone";
import type { BoardRepo, DayMoney } from "./ports";

/** What the day leaves the business (B897): done jobs as closed, open ones as the close would split them now. */
const leftOf = ({ doneCents, open }: DayMoney): number =>
  open.reduce(
    (sum, job) => sum + splitQuote({ ...job, techPercent: percentOf(job) }).businessKeepsCents,
    doneCents,
  );

/** What came in today (B923): a job whose invoice still waits is done, not paid. */
const paidOf = ({ closed, revenueCents }: Pick<Board, "closed" | "revenueCents">): number =>
  closed
    .filter(({ isUnpaid }) => isUnpaid)
    .reduce(
      (left, { amountCents, taxCents }) => left - (amountCents ?? 0) - (taxCents ?? 0),
      revenueCents,
    );

export const getBoard =
  ({ boards }: { boards: BoardRepo }) =>
  async (userId: string, businessId: string): Promise<Board> => {
    const { leftToday, seesPaid, totals, ...board } = await boards.read(userId, businessId);
    return {
      ...board,
      totals: {
        ...totals,
        leftCents: leftToday && leftOf(leftToday),
        paidCents: seesPaid ? paidOf(board) : null,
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
