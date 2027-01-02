// A job type's name after other words. Spec: agent-os/specs/2026-12-28-1400-servlex-look

/** "lockout", but "AC repair". */
export const inLine = (name: string): string =>
  /^\p{Lu}(\P{Lu}|$)/u.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name;
