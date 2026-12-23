// The caller's own login and name: the sidebar's footer and Today's greeting (B483, moved down from
// the shell), one read for both.
import { getMyLogin, valueOrThrow } from "@jovi/shared";
import { getApi } from "../../api";

const FIVE_MINUTES = 5 * 60 * 1000;

export const myLoginQuery = {
  queryKey: ["shell", "login"] as const,
  queryFn: async () => valueOrThrow(await getApi().call(getMyLogin, {})),
  staleTime: FIVE_MINUTES,
};
