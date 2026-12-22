// Cards side by side, equal in height, fewer in a row when narrow. The app can't style a
// `@jovi/ui/web` card, so each sits in its own box here.
import { Children, type CSSProperties, type ReactNode } from "react";

const row: CSSProperties = { display: "flex", flexWrap: "wrap", gap: "var(--space-xl)" };

const box = (minWidth: number): CSSProperties => ({
  // grid: the card fills the box, as high as the highest of the row.
  display: "grid",
  flex: `1 1 ${minWidth}px`,
  minInlineSize: `min(100%, ${minWidth}px)`,
});

/** `minWidth`: how narrow a card gets before it goes to the next line. */
export function CardsRow({ minWidth = 280, children }: { minWidth?: number; children: ReactNode }) {
  return (
    <div style={row}>
      {Children.map(children, (card) => (card ? <div style={box(minWidth)}>{card}</div> : null))}
    </div>
  );
}

const skeleton = (blockSize: number): CSSProperties => ({
  blockSize,
  borderRadius: "var(--radius-lg)",
  background: "var(--color-soft)",
});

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
