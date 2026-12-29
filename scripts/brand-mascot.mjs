// node scripts/brand-mascot.mjs: draws every app's mascot pictures again from design/v4/bax/poses.
// Run it after a picture changes or an app needs a new pose. Needs Chromium
// (PLAYWRIGHT_CHROMIUM_PATH, or Playwright's own) and `cwebp` (apt or brew: `webp`), which saves the
// phone's pictures a fifth smaller than a browser can. Steps: design/brand/README.md.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

/** Who shows which pose, in px of the file's width: twice its size on the page, at most the source's. */
export const PICTURES = [
  {
    folder: "apps/web/src/features/brand/assets",
    poses: { asleep: 720, lean: 272, peek: 900, "thumbs-up": 240, wave: 240, "with-app": 1440 },
  },
  {
    folder: "apps/mobile/assets",
    poses: {
      asleep: 480,
      lean: 300,
      paid: 480,
      peek: 900,
      sticker: 240,
      "thumbs-up": 276,
      unplugged: 480,
      wave: 900,
      "with-app": 1200,
    },
    // All frames of a movement in one picture, from `moving/`: 6 by 5, each 560. `repeats`: a
    // source frame that shows the same as an earlier one is left out, and the rest close up.
    moving: { closed: { columns: 6, rows: 5, side: 560, repeats: { 5: 4, 15: 14, 26: 22 } } },
    small: true,
  },
];

/**
 * How `cwebp` saves the phone's pictures (B575), by its color quality. The see-through part stays
 * exact: a lower `-alpha_q` saves more, but shows rings in his soft shadow.
 */
const QUALITY = { pose: "82", moving: "60" };

/** The phone's own start screen (app.json) takes only PNG. */
const START_SCREEN = { file: "apps/mobile/assets/splash-mascot.png", pose: "wave", size: 900 };

/**
 * What the API sends (apps/api/src/platform/mascot.ts): JPEG, as mail apps and phones show no WebP,
 * on his yellow, the color `bg/mascot`. `width` wider than `size` puts him in the middle of a banner.
 */
const YELLOW = "#FFC83D";
export const SENT = [
  // Only invites sent before B940 still load it.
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

/** Runs in the browser: the same frames without the ones that repeat, as a PNG data address. */
async function closeUp({ source, columns, rows, side, repeats }) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = columns * side;
  canvas.height = rows * side;
  const context = canvas.getContext("2d");
  const at = (frame) => [(frame % columns) * side, Math.floor(frame / columns) * side];
  Array.from({ length: columns * rows }, (_, frame) => frame)
    .filter((frame) => !(frame in repeats))
    .forEach((frame, place) => {
      context.drawImage(image, ...at(frame), side, side, ...at(place), side, side);
    });
  return canvas.toDataURL("image/png");
}

const bytesOf = (address) => Buffer.from(address.slice(address.indexOf(",") + 1), "base64");

/** Saves a PNG as a small WebP. */
function saveSmall(file, png, quality) {
  const folder = mkdtempSync(join(tmpdir(), "jovi-mascot-"));
  try {
    const drawn = join(folder, "drawn.png");
    writeFileSync(drawn, png);
    const exactEdge = ["-alpha_q", "100", "-alpha_filter", "best"];
    const args = ["-quiet", "-m", "6", "-q", quality, ...exactEdge, drawn, "-o", file];
    execFileSync("cwebp", args, { stdio: "inherit" });
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

async function main() {
  const { chromium } = createRequire(`${root}packages/ui/package.json`)("@playwright/test");
  const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH });
  const page = await browser.newPage();
  const sourceOf = (path) =>
    `data:image/webp;base64,${readFileSync(`${root}design/v4/bax/${path}.webp`).toString("base64")}`;
  const draw = async ({ file, pose, small = false, type = "image/webp", ...look }) => {
    const source = sourceOf(`poses/${pose}`);
    const drawn = await page.evaluate(resize, {
      source,
      type: small ? "image/png" : type,
      ...look,
    });
    if (small) saveSmall(`${root}${file}`, bytesOf(drawn), QUALITY.pose);
    else writeFileSync(`${root}${file}`, bytesOf(drawn));
  };
  for (const { folder, poses, moving = {}, small } of PICTURES) {
    mkdirSync(`${root}${folder}`, { recursive: true });
    for (const [pose, size] of Object.entries(poses)) {
      await draw({ file: `${folder}/mascot-${pose}.webp`, pose, size, small });
    }
    for (const [name, frames] of Object.entries(moving)) {
      const drawn = await page.evaluate(closeUp, { source: sourceOf(`moving/${name}`), ...frames });
      saveSmall(`${root}${folder}/mascot-${name}.webp`, bytesOf(drawn), QUALITY.moving);
    }
  }
  await draw({ ...START_SCREEN, type: "image/png" });
  mkdirSync(`${root}apps/web/public/mascot`, { recursive: true });
  for (const picture of SENT) await draw({ ...picture, type: "image/jpeg", color: YELLOW });
  await browser.close();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
