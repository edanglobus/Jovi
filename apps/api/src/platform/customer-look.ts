/**
 * The colors of the pages and emails the API makes: those of the `servlex` background in packages/tokens.
 * No blue on what customers get: it comes from the business, not from us. The job link pages, for techs, add their own.
 * Spec: agent-os/specs/2026-12-28-1400-servlex-look (B918, B940)
 */
export const look = {
  ink: "#111318",
  words: "#3F434C",
  quiet: "#60656F",
  line: "#E6E7EC",
  ground: "#F2F3F7",
  paid: "#17713F",
} as const;
