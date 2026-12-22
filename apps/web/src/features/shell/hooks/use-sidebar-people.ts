// The sidebar's business card and user footer (B344). Display only: a read still loading or
// failed shows no card or footer, and the page renders anyway.
import type { BusinessActions } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { viewAllBusiness } from "../../ui";
import { readMyBusinesses, readMyLogin } from "../api";

const FIVE_MINUTES = 5 * 60 * 1000;

/** The business the pages show (first with `job.view_all`), never another one's name. */
export function useBusinessCard(
  businesses: BusinessActions,
): { name: string; owner: boolean } | null {
  const { data } = useQuery({
    queryKey: ["shell", "businesses"],
    queryFn: readMyBusinesses,
    staleTime: FIVE_MINUTES,
  });
  const shownId = viewAllBusiness(businesses);
  const shown = data?.businesses.find((business) => business.id === shownId);
  return shown ? { name: shown.name, owner: shown.owner } : null;
}

/** The username (else the email) and the email under it; null on 404 or a failed read. */
export function useUserFooter(): { name: string; detail?: string } | null {
  const { data } = useQuery({
    queryKey: ["shell", "login"],
    queryFn: readMyLogin,
    staleTime: FIVE_MINUTES,
  });
  if (!data) return null;
  return data.username ? { name: data.username, detail: data.email } : { name: data.email };
}
