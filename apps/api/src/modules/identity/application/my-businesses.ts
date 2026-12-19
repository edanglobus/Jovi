// The caller's own businesses with names (B80), for the New job business picker.
import type { MyBusiness } from "@jovi/shared";
import type { MyBusinessesRepo } from "./ports";

export const listMyBusinesses =
  ({ businesses }: { businesses: MyBusinessesRepo }) =>
  async (userId: string): Promise<{ businesses: MyBusiness[] }> => ({
    businesses: await businesses.list(userId),
  });
