import type { StreetScene } from "@jovi/shared";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { pictures } from "./Mascot";
import { streetPictures } from "./street-pictures";
import { streetRoom } from "./street-room";
import "./street.css";

const NOTHING_MEASURED = { height: 0, start: null as number | null };

/** From the top of `<main>` to the header's end with its margin, and where the houses start. */
function measure(main: HTMLElement, header: HTMLElement): typeof NOTHING_MEASURED {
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
    start: streetRoom({
      pageWidth: page.width,
      wordsEnd: Math.max(0, ...ends),
      buttonsStart: button ? button.left - page.left : page.width,
    }),
  };
}

/**
 * The mascot's street behind a page's header (the `<header>` inside), from the top of `<main>`. It
 * takes no room. The page around it needs its own layer (`isolation`), or `<main>` covers it.
 */
export function MascotStreet({ sky, pose, children }: StreetScene & { children: ReactNode }) {
  const around = useRef<HTMLDivElement>(null);
  const [{ height, start }, setSizes] = useState(NOTHING_MEASURED);
  const measureNow = () => {
    const main = around.current?.closest("main");
    const header = around.current?.querySelector("header");
    if (!main || !header) return;
    const next = measure(main, header);
    setSizes((held) => (held.height === next.height && held.start === next.start ? held : next));
  };
  // Each render: a longer title keeps its box, so no size change tells of it.
  useLayoutEffect(measureNow);
  // biome-ignore lint/correctness/useExhaustiveDependencies: it reads only the page, never a prop.
  useEffect(() => {
    const main = around.current?.closest("main");
    const header = around.current?.querySelector("header");
    if (!main || !header) return;
    const sizes = new ResizeObserver(measureNow);
    for (const box of [main, header, ...header.children]) sizes.observe(box);
    // The words get another width when their font arrives.
    let isOpen = true;
    void document.fonts?.ready.then(() => isOpen && measureNow());
    return () => {
      isOpen = false;
      sizes.disconnect();
    };
  }, []);
  return (
    <div ref={around}>
      <span className="street" aria-hidden="true" style={{ blockSize: height }}>
        <Scene sky={sky} pose={pose} start={start} />
      </span>
      {children}
    </div>
  );
}

/** The same street, small, for the picture of a page. Fills its box's width. */
export function SmallMascotStreet({ sky, pose }: StreetScene) {
  return (
    <span className="street street-small" aria-hidden="true">
      <Scene sky={sky} pose={pose} start="50%" />
    </span>
  );
}

function Scene({
  sky,
  pose,
  start,
}: StreetScene & { start: CSSProperties["insetInlineStart"] | null }) {
  return (
    <>
      <img className="street-sky" src={streetPictures[sky].sky} alt="" />
      {start === null ? null : (
        <span className="street-houses" style={{ insetInlineStart: start }}>
          <img src={streetPictures[sky].houses} alt="" />
          {pose ? <img className="street-mascot" src={pictures[pose]} alt="" /> : null}
        </span>
      )}
    </>
  );
}
