// Reads which background pictures are drawn, by their files and data. Never shipped.
import { drawScene, type Look, type Scene } from "@jovi/shared";

const filesIn = (scope: Element, name: RegExp) =>
  [...scope.outerHTML.matchAll(name)].map(([, file]) => file);

/** What of the street is drawn here, by its files: "houses-morning". */
export const streetIn = (scope: Element = document.body) =>
  filesIn(scope, /street-(houses-(?:morning|evening|night))\.svg/g).sort();

/** Every picture of the mascot here, by its pose. */
export const mascotsIn = (scope: Element = document.body) =>
  filesIn(scope, /mascot-([a-z-]+)\.webp/g);

/** The scenes drawn here (B781), as they are in the page: one drawing each. */
export const scenesIn = (scope: Element = document.body) =>
  [...scope.querySelectorAll<HTMLImageElement>('img[src^="data:image/svg+xml,"]')].map((one) =>
    decodeURIComponent(one.src.slice("data:image/svg+xml,".length)),
  );

/** The web's large drawing of this scene. */
export const wideScene = (scene: Scene, look: Look, share: number, hasMascot: boolean) =>
  drawScene({ scene, size: "wide", look, share, hasMascot });
