// The owner's board for one business (B20). The database decides the lists by the business day.
import type { Board } from "@jovi/shared";
import { phoneToCall } from "./own-phone";
import type { BoardRepo } from "./ports";

export const getBoard =
  ({ boards }: { boards: BoardRepo }) =>
  async (userId: string, businessId: string): Promise<Board> => {
    const board = await boards.read(userId, businessId);
    return {
      ...board,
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
