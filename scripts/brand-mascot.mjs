// node scripts/brand-mascot.mjs: draws every app's mascot pictures again from design/v4/bax/poses.
// Run it after a picture changes or an app needs a new pose. Needs Chromium
// (PLAYWRIGHT_CHROMIUM_PATH, or Playwright's own). Steps: design/brand/README.md.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

/** Who shows which pose, in px of the file: twice its size on the page, at most the source's. */
export const PICTURES = [
  {
    folder: "apps/web/src/features/brand/assets",
    poses: { asleep: 720, peek: 600, wave: 900 },
  },
];

/** Runs in the browser: the picture at another size, as a webp data address. */
async function resize({ source, size }) {
  const image = new Image();
  image.src = source;
  await image.decode();
  // Already that size: a second save would only lose quality.
  if (image.width === size) return source;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, size, size);
  return canvas.toDataURL("image/webp", 0.86);
}

async function main() {
  const { chromium } = createRequire(`${root}packages/ui/package.json`)("@playwright/test");
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
  const page = await browser.newPage();
  for (const { folder, poses } of PICTURES) {
    mkdirSync(`${root}${folder}`, { recursive: true });
    for (const [pose, size] of Object.entries(poses)) {
      const bytes = readFileSync(`${root}design/v4/bax/poses/${pose}.webp`).toString("base64");
      const drawn = await page.evaluate(resize, {
        source: `data:image/webp;base64,${bytes}`,
        size,
      });
      writeFileSync(
        `${root}${folder}/mascot-${pose}.webp`,
        Buffer.from(drawn.slice(drawn.indexOf(",") + 1), "base64"),
      );
    }
  }
  await browser.close();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
