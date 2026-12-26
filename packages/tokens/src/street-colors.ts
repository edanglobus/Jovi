// The colors of the street behind Today on the phone (design/v4/backgrounds/scenes). A drawing, so these
// are not semantic: the top color, the page and all words come from the look and the background.

/** `shine`: the sun or moon. `ground` runs into the page's own color. */
export type StreetColors = {
  sky: readonly [top: string, bottom: string];
  ground: string;
  shine: string;
  house: string;
  roof: string;
  window: string;
  /** At night some windows are dark. */
  hasLights: boolean;
  star: string | null;
};

export const streetColors: Record<"morning" | "evening" | "night", StreetColors> = {
  morning: {
    sky: ["#BCD6FF", "#F3F0E8"],
    ground: "#D3E0F8",
    shine: "#FFC24A",
    house: "#B9CFFA",
    roof: "#8FB0F3",
    window: "#FFFFFF",
    hasLights: false,
    star: null,
  },
  evening: {
    sky: ["#C3C6F5", "#FFE0C6"],
    ground: "#DDCDEB",
    shine: "#FF9F5A",
    house: "#BDB5EB",
    roof: "#958FDD",
    window: "#FFEFB8",
    hasLights: true,
    star: null,
  },
  night: {
    sky: ["#0A1230", "#1D3270"],
    ground: "#192A5C",
    shine: "#FFE3A0",
    house: "#243C80",
    roof: "#1A2D65",
    window: "#FFCB55",
    hasLights: true,
    star: "#FFFFFF",
  },
};
