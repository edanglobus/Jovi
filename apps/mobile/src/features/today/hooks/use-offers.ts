// The offers on the new Today, for a tech and for an owner who takes jobs (B900): none from a business they take no
// jobs from now, and each says when it clashes with a job they have.
import { useOfferRail, useTakingSwitches, type useTechDay } from "../../tech-job";

export function useOffers(
  accepts: boolean,
  { read }: Pick<ReturnType<typeof useTechDay>, "read">,
  isQuiet: boolean,
) {
  const switches = useTakingSwitches(isQuiet);
  const offers = useOfferRail(accepts, {
    schedule: read?.schedule,
    saved: read?.saved ?? [],
    off: switches.filter(({ on }) => !on).map(({ businessId }) => businessId),
  });
  return { offers, switches };
}
