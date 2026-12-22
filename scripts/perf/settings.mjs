// The fixed LCP run settings (B337): the Lighthouse mobile preset, so runs months apart compare.
// No storageState: every load starts signed out, so no token or business data is ever saved.

export const lcpSettings = {
  viewport: { width: 390, height: 844 },
  cpuSlowdown: 4,
  rttMs: 150,
  downKbps: 1600,
  upKbps: 750,
  cache: false,
  freshContextPerLoad: true,
  loads: 5,
  path: "/login",
  storageState: undefined,
  screenshots: [
    { path: "/login", viewport: { width: 1440, height: 900 }, file: "login-1440x900.png" },
    { path: "/login", viewport: { width: 390, height: 844 }, file: "login-390x844.png" },
  ],
};
