// One read of a business's balances, for every hook that needs them under `balancesKey`.
import { orRefused } from "@jovi/shared";
import { api, valueOrThrow } from "../auth";
import { askBalances } from "./owner-balances";

export const askAll = (businessId: string) =>
  orRefused(
    async () =>
      valueOrThrow(await askBalances((route, input) => api.call(route, input), businessId))
        .balances,
  );
