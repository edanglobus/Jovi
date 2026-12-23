// The estimate page (B333): what the link in the estimate email shows, and the customer's answer.
// Spec: agent-os/specs/2026-12-23-1332-estimate-approve-page
import type { EstimateDecision } from "@jovi/shared";
import type { LogoUrl } from "./customer-email";
import type { EstimatePageFacts, EstimateRepo } from "./ports";

export interface EstimateTarget {
  businessId: string;
  estimateId: string;
  /** Hash of the address the link was mailed to; none in links from before B533. Never log it. */
  inbox?: string | undefined;
}

/** What the page shows: the facts, plus the logo link when there is one to show. */
export type EstimatePage =
  | (Exclude<EstimatePageFacts, { outcome: "not_found" }> & { logoUrl: string | null })
  | { outcome: "not_found" };

/** The jobs module's decision with no caller (`decideEstimate`). */
export type DecideEstimate = (
  businessId: string,
  estimateId: string,
  decision: EstimateDecision,
  inbox: string | null,
) => Promise<
  { outcome: "decided"; decision: EstimateDecision; decidedAt: string } | { outcome: string }
>;

interface Deps {
  estimates: EstimateRepo;
  readToken: (token: string) => EstimateTarget | null;
  logoUrl?: LogoUrl | undefined;
}

const pageOf =
  ({ estimates, logoUrl }: Deps) =>
  async ({ businessId, estimateId, inbox }: EstimateTarget): Promise<EstimatePage> => {
    const facts = await estimates.page(businessId, estimateId, inbox ?? null);
    if (facts.outcome === "not_found") return facts;
    const logo = facts.logoId && logoUrl ? logoUrl(businessId, facts.logoId) : null;
    return { ...facts, logoUrl: logo };
  };

/** Reads only: mail scanners open links. */
export const estimatePage = (deps: Deps) => async (token: string) => {
  const target = deps.readToken(token);
  return target ? pageOf(deps)(target) : ({ outcome: "not_found" } as const);
};

/** Decides an open version, and answers the page as it stands after. */
export const answerEstimate =
  (deps: Deps) =>
  async (
    token: string,
    decision: EstimateDecision,
    decide: DecideEstimate,
  ): Promise<EstimatePage> => {
    const target = deps.readToken(token);
    if (!target) return { outcome: "not_found" };
    const page = await pageOf(deps)(target);
    if (page.outcome !== "found" || page.status !== "sent") return page;
    const answer = await decide(
      target.businessId,
      target.estimateId,
      decision,
      target.inbox ?? null,
    );
    // Saved: no second read, as a failed one would say that nothing changed.
    if ("decidedAt" in answer) {
      return { ...page, status: answer.decision, decidedAt: answer.decidedAt };
    }
    return pageOf(deps)(target);
  };
