// The sidebar's business card and user footer (B344). Display only: a read still loading or
// failed shows no card or footer, and the page renders anyway.
import type { BusinessActions } from "@jovi/shared";
import { useQuery } from "@tanstack/react-query";
import { myBusinessesQuery, myLoginQuery, viewAllBusiness } from "../../ui";

/** The business the pages show (first with `job.view_all`), never another one's name. */
export function useBusinessCard(
  businesses: BusinessActions,
): { name: string; owner: boolean } | null {
  const { data } = useQuery(myBusinessesQuery);
  const shownId = viewAllBusiness(businesses);
  const shown = data?.businesses.find((business) => business.id === shownId);
  return shown ? { name: shown.name, owner: shown.owner } : null;
}

/** The name (else the username) over the email, else the email alone; null on 404 or a failed read. */
export function useUserFooter(): { name: string; detail?: string } | null {
  const { data } = useQuery(myLoginQuery);
  if (!data) return null;
  const name = data.name?.trim() || data.username;
  return name ? { name, detail: data.email } : { name: data.email };
}
