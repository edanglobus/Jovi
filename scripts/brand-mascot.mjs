// node scripts/brand-mascot.mjs: draws every app's mascot pictures again from design/v4/bax/poses.
// Run it after a picture changes or an app needs a new pose. Needs Chromium
// (PLAYWRIGHT_CHROMIUM_PATH, or Playwright's own). Steps: design/brand/README.md.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

/** Who shows which pose, in px of the file's width: twice its size on the page, at most the source's. */
export const PICTURES = [
  {
    folder: "apps/web/src/features/brand/assets",
    poses: { asleep: 720, peek: 600, "with-app": 1440 },
  },
  {
    folder: "apps/mobile/assets",
    poses: {
      asleep: 480,
      paid: 480,
      peek: 600,
      sticker: 240,
      unplugged: 480,
      wave: 900,
      "with-app": 1200,
    },
    // All frames of a movement in one picture, from `moving/`: 6 by 5, each 360.
    // The source has this size already, so it is copied: a browser can't save a soft edge this small.
    moving: { closed: 2160 },
  },
];

/** The phone's own start screen (app.json) takes only PNG. */
const START_SCREEN = { file: "apps/mobile/assets/splash-mascot.png", pose: "wave", size: 900 };

/**
 * What the API sends (apps/api/src/platform/mascot.ts): JPEG, as mail apps and phones show no WebP,
 * on his yellow, the color `bg/mascot`. `width` wider than `size` puts him in the middle of a banner.
 */
const YELLOW = "#FFC83D";
export const SENT = [
  { file: "apps/web/public/mascot/invite.jpg", pose: "wave", size: 660, width: 1244, height: 580 },
  { file: "apps/web/public/mascot/face.jpg", pose: "face", size: 256 },
  { file: "apps/web/public/mascot/face-happy.jpg", pose: "face-happy", size: 256 },
];

/** Runs in the browser: the picture at another size, as a data address. */
async function resize({ source, size, type, width = size, height, color }) {
  const image = new Image();
  image.src = source;
  await image.decode();
  // Already that size: a second save would only lose quality.
  if (image.width === size && source.includes(type)) return source;
  const drawnHeight = (size * image.height) / image.width;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height ?? Math.round(drawnHeight);
  const context = canvas.getContext("2d");
  context.imageSmoothingQuality = "high";
  if (color) {
    context.fillStyle = color;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(
    image,
    (width - size) / 2,
    (canvas.height - drawnHeight) / 2,
    size,
    drawnHeight,
  );
  return canvas.toDataURL(type, 0.86);
}

async function main() {
  const { chromium } = createRequire(`${root}packages/ui/package.json`)("@playwright/test");
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
  const page = await browser.newPage();
  const draw = async ({ file, pose, from = "poses", type = "image/webp", ...look }) => {
    const bytes = readFileSync(`${root}design/v4/bax/${from}/${pose}.webp`).toString("base64");
    const source = `data:image/webp;base64,${bytes}`;
    const drawn = await page.evaluate(resize, { source, type, ...look });
    writeFileSync(`${root}${file}`, Buffer.from(drawn.slice(drawn.indexOf(",") + 1), "base64"));
  };
  for (const { folder, poses, moving = {} } of PICTURES) {
    mkdirSync(`${root}${folder}`, { recursive: true });
    for (const [pose, size] of Object.entries(poses)) {
      await draw({ file: `${folder}/mascot-${pose}.webp`, pose, size });
    }
    for (const [pose, size] of Object.entries(moving)) {
      await draw({ file: `${folder}/mascot-${pose}.webp`, from: "moving", pose, size });
    }
  }
  await draw({ ...START_SCREEN, type: "image/png" });
  mkdirSync(`${root}apps/web/public/mascot`, { recursive: true });
  for (const picture of SENT) await draw({ ...picture, type: "image/jpeg", color: YELLOW });
  await browser.close();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
