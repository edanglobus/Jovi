// A phone number is there to call the tech, and nobody calls themselves (B882): the caller's own is left out.
// Spec: agent-os/specs/2026-12-27-1700-after-release-fixes

/** The tech's phone to call, or null when the tech is the caller. */
export const phoneToCall = (
  callerId: string,
  techId: string | null,
  phone: string | null,
): string | null => (techId === callerId ? null : phone);
