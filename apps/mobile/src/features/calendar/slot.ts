// New job from a free hour of the calendar: what its route gets.
// Spec: agent-os/specs/2026-12-24-0040-phone-calendar-v4

export interface Slot {
  businessId: string;
  /** UTC start. */
  scheduledAt: string;
  /** null: nobody is picked, or no `job.assign` here. */
  tech: { id: string; name: string } | null;
}

export const newJobParams = ({ businessId, scheduledAt, tech }: Slot): Record<string, string> => ({
  businessId,
  scheduledAt,
  ...(tech && { techId: tech.id, techName: tech.name }),
});
