// Design tokens. Names and values mirror the Figma variables "Jovi v3/Color" and
// "Jovi/Space & Radius". Change a value here and in Figma together, never in a screen.

export const colors = {
  background: "#F2F2F4",
  surface: "#FFFFFF",
  ink: "#0B0B0F",
  inkMuted: "#6B6B76",
  accent: "#2F5BEA",
  success: "#1F8A4C",
  warning: "#B7791F",
  danger: "#C53030",
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radius = { sm: 8, md: 12, lg: 20, full: 999 } as const;

export const typography = {
  fontFamily: "Geist",
  monoFamily: "Geist Mono",
  minSize: 12,
} as const;
