// node scripts/brand-icons.mjs: draws every app icon file again from design/brand/app-icon.svg.
// Run it after the icon changes. Needs Chromium (PLAYWRIGHT_CHROMIUM_PATH, or Playwright's own)
// and `cwebp` (apt or brew: `webp`).
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { LOGO_LINE, START_LOGO } from "../packages/ui/src/icons/logo-line.ts";

const root = fileURLToPath(new URL("..", import.meta.url));
const source = `${root}design/brand/app-icon.svg`;
const assets = `${root}apps/mobile/assets`;
const { chromium } = createRequire(`${root}packages/ui/package.json`)("@playwright/test");

// The phone rounds the corners itself, so its pictures are full squares.
const rounded = readFileSync(source, "utf8");
const square = rounded.replaceAll(' rx="9"', "");
const without = (id) => square.replace(new RegExp(`<g id="${id}">[\\s\\S]*?</g>`), "");
// Android shows the middle two thirds of its layers, so the mark sits in a bigger empty square.
const padded = (svg) => svg.replace('viewBox="0 0 36 36"', 'viewBox="-9 -9 54 54"');
// The test app (apps/mobile/app.config.ts): the same mark, dark with a yellow dot.
const DEV_COLORS = { "#4A74FF": "#3A4657", "#2F5BEA": "#1C2430", "#1A36B8": "#0E131B" };
const forDev = (svg) =>
  Object.entries(DEV_COLORS)
    .reduce((drawn, [from, to]) => drawn.replaceAll(from, to), svg)
    .replace(/(<circle [^>]*fill=")#fff"/, '$1#FFC833"');

// The phone's own start screen: the logo before its line is drawn, the first frame of `StartPage` in @jovi/ui.
const { viewBox, path: line, width: thick, dot } = LOGO_LINE;
const startLogo = `<svg width="36" height="36" viewBox="${viewBox}"><g opacity=".302"><path d="${line}" fill="none" stroke="#fff" stroke-width="${thick}" stroke-linecap="round"/></g><circle cx="${dot.cx}" cy="${dot.cy}" r="${dot.r}" fill="#fff" opacity=".302"/></svg>`;

const pictures = [
  { path: `${assets}/splash-logo.png`, svg: startLogo, size: START_LOGO * 4 },
  { path: `${root}design/brand/app-icon-1024.png`, svg: square, size: 1024 },
  { path: `${assets}/icon.png`, svg: square, size: 1024 },
  { path: `${assets}/app-mark.png`, svg: square, size: 192 },
  { path: `${assets}/android-icon-background.png`, svg: without("mark"), size: 512 },
  { path: `${assets}/android-icon-foreground.png`, svg: padded(without("back")), size: 512 },
  { path: `${assets}/android-icon-monochrome.png`, svg: padded(without("back")), size: 432 },
  { path: `${assets}/icon-dev.png`, svg: forDev(square), size: 1024 },
  { path: `${assets}/android-icon-background-dev.png`, svg: forDev(without("mark")), size: 512 },
  {
    path: `${assets}/android-icon-foreground-dev.png`,
    svg: forDev(padded(without("back"))),
    size: 512,
  },
];

copyFileSync(source, `${root}apps/web/public/app-mark.svg`);
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
const page = await browser.newPage();
for (const { path, svg, size } of pictures) {
  await page.setViewportSize({ width: size, height: size });
  const sized = svg.replace('width="36" height="36"', `width="${size}" height="${size}"`);
  await page.setContent(`<style>body{margin:0}svg{display:block}</style>${sized}`);
  await page.screenshot({ path, omitBackground: true });
}
await browser.close();

// In the app's bundle, unlike the others: the same pixels as WebP are smaller (B575).
const mark = `${assets}/app-mark.png`;
execFileSync("cwebp", ["-quiet", "-lossless", "-z", "9", mark, "-o", `${assets}/app-mark.webp`]);
rmSync(mark);
