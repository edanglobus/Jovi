import { sceneOf } from "@jovi/shared";
import { lazy, Suspense, useSyncExternalStore } from "react";
import { getBackgroundStore } from "../look-store";
import "../page-background.css";
import type { PageDrawingProps } from "./PageDrawing";

/** Not in the first load: most have Clean. One that can't load leaves only the color. */
const PageDrawing = lazy(() =>
  import("./PageDrawing").then(
    (file) => ({ default: file.PageDrawing }),
    () => ({ default: () => null }),
  ),
);

/**
 * This browser's background behind a whole page, for the start of a positioned box. It stays while the page
 * moves over it. Clean has none.
 */
export function PageBackground({ isPhone }: Pick<PageDrawingProps, "isPhone">) {
  const store = getBackgroundStore();
  // Clean where there is no browser to ask.
  const background = useSyncExternalStore(store.subscribe, store.choice, () => "clean" as const);
  if (background === "clean") return null;
  const isDrawn = background === "street" || sceneOf(background) !== null;
  return (
    <div
      className={isDrawn && isPhone ? "page-background has-room" : "page-background"}
      aria-hidden="true"
    >
      <div>
        <Suspense fallback={null}>
          <PageDrawing background={background} isPhone={isPhone} />
        </Suspense>
      </div>
    </div>
  );
}
