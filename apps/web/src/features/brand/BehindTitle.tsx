import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { type PicturePlace, type PictureSizes, pictureRoom } from "./picture-room";
import "./behind-title.css";

const NOTHING_MEASURED = { height: 0, place: null as PicturePlace | null };

/** From the top of `<main>` to the header's end with its margin, and the picture's place. */
function measure(main: HTMLElement, header: HTMLElement, sizes: PictureSizes) {
  const page = main.getBoundingClientRect();
  // The words, not their boxes: those are as wide as the page allows.
  const ends = [...header.querySelectorAll("h1, p")].map((line) => {
    const words = document.createRange();
    words.selectNodeContents(line);
    return words.getBoundingClientRect().right - page.left;
  });
  const button = header.querySelector("button")?.getBoundingClientRect();
  const margin = Number.parseFloat(getComputedStyle(header).marginBlockEnd) || 0;
  return {
    height: header.getBoundingClientRect().bottom - page.top + margin,
    place: pictureRoom({
      ...sizes,
      pageWidth: page.width,
      wordsEnd: Math.max(0, ...ends),
      buttonsStart: button ? button.left - page.left : page.width,
    }),
  };
}

const isSame = (one: typeof NOTHING_MEASURED, other: typeof NOTHING_MEASURED) =>
  one.height === other.height &&
  one.place?.start === other.place?.start &&
  one.place?.isShort === other.place?.isShort;

const boxesOf = (around: RefObject<HTMLDivElement | null>) => {
  const main = around.current?.closest("main");
  const header = around.current?.querySelector("header");
  return main && header ? { main, header } : null;
};

/**
 * A picture behind a page's header (the `<header>` inside), from the top of `<main>`. It takes no
 * room. The page around it needs its own layer (`isolation`), or `<main>` covers it.
 */
export function BehindTitle({
  width,
  needs,
  wants,
  picture,
  children,
}: PictureSizes & {
  /** `place`: null is no room beside the words, only the sky. */
  picture: (place: PicturePlace | null) => ReactNode;
  children: ReactNode;
}) {
  const around = useRef<HTMLDivElement>(null);
  const [{ height, place }, setSizes] = useState(NOTHING_MEASURED);
  const measureNow = () => {
    const boxes = boxesOf(around);
    if (!boxes) return;
    const next = measure(boxes.main, boxes.header, { width, needs, wants });
    setSizes((held) => (isSame(held, next) ? held : next));
  };
  const latest = useRef(measureNow);
  // Each render: a longer title keeps its box, so no size change tells of it.
  useLayoutEffect(() => {
    latest.current = measureNow;
    measureNow();
  });
  useEffect(() => {
    const boxes = boxesOf(around);
    if (!boxes) return;
    const again = () => latest.current();
    const sizes = new ResizeObserver(again);
    for (const box of [boxes.main, boxes.header, ...boxes.header.children]) sizes.observe(box);
    // The words get another width when their font arrives.
    let isOpen = true;
    void document.fonts?.ready.then(() => isOpen && again());
    return () => {
      isOpen = false;
      sizes.disconnect();
    };
  }, []);
  return (
    <div ref={around}>
      <span className="behind-title" aria-hidden="true" style={{ blockSize: height }}>
        {picture(place)}
      </span>
      {children}
    </div>
  );
}

/** The same picture, small, for the picture of a page. Fills its box's width. */
export const SmallBehindTitle = ({ children }: { children: ReactNode }) => (
  <span className="behind-title behind-title-small" aria-hidden="true">
    {children}
  </span>
);
