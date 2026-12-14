// The owner's board for one business (B20). The database decides the lists by the business day.
import type { Board } from "@jovi/shared";
import type { BoardRepo } from "./ports";

export const getBoard =
  ({ boards }: { boards: BoardRepo }) =>
  (userId: string, businessId: string): Promise<Board> =>
    boards.read(userId, businessId);
