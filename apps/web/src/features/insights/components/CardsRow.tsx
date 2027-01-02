// Cards side by side, equal in height, fewer in a row when narrow. The app can't style a
// `@jovi/ui/web` card, so each sits in its own box here.
import { Children, type CSSProperties, type ReactNode } from "react";

const row: CSSProperties = { display: "flex", flexWrap: "wrap", gap: "var(--space-xl)" };

const box = (minWidth: number, grow: number): CSSProperties => ({
  // grid: the card fills the box, as high as the highest of the row.
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  flex: `${grow} 1 ${minWidth}px`,
  minInlineSize: `min(100%, ${minWidth}px)`,
});

/** One card's part of a row: how narrow it gets before it wraps, and its share of what is left. */
export type CardWidth = { min: number; grow: number };

/** A month's first card beside its six months. */
export const TOP_WIDTHS: readonly CardWidth[] = [
  { min: 320, grow: 9 },
  { min: 460, grow: 22 },
];
/** Two cards of the same width. */
export const HALVES = { minWidth: 420 };
/** Only as tall as its rows, beside a neighbor with more (B1020). */
export const asTall: CSSProperties = { alignSelf: "start", minInlineSize: 0 };
/** At the card's bottom, however high its neighbor is. */
export const atBottom: CSSProperties = { marginBlockStart: "auto" };

/** `widths`: one per card; left out, all cards are `minWidth` or wider, and equal. */
export function CardsRow({
  minWidth = 280,
  widths,
  children,
}: {
  minWidth?: number;
  widths?: readonly CardWidth[];
  children: ReactNode;
}) {
  return (
    <div style={row}>
      {Children.toArray(children).map((card, index) => {
        const { min, grow } = widths?.[index] ?? { min: minWidth, grow: 1 };
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: cards keep their places
          <div key={index} style={box(min, grow)}>
            {card}
          </div>
        );
      })}
    </div>
  );
}

const skeleton = (blockSize: number): CSSProperties => ({
  blockSize,
  borderRadius: "var(--radius-lg)",
  background: "var(--color-soft)",
});

/** As high as a card with its three rows, so nothing below jumps. */
const CARD_HEIGHT = 340;

/** One gray box in a card's place. */
export const CardLoading = () => <div data-skeleton="card" style={skeleton(CARD_HEIGHT)} />;

/** 07 Loading: gray boxes in the cards' place. */
export function CardsLoading({
  kind,
  count,
  blockSize,
  minWidth,
}: {
  kind: "card" | "tile";
  count: number;
  blockSize: number;
  minWidth?: number;
}) {
  return (
    <CardsRow {...(minWidth !== undefined && { minWidth })}>
      {Array.from({ length: count }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: equal boxes in a fixed order
        <div key={index} data-skeleton={kind} style={skeleton(blockSize)} />
      ))}
    </CardsRow>
  );
}
