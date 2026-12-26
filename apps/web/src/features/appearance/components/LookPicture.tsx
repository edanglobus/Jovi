import type { Look } from "@jovi/shared";

/** A small page in one look, or half and half. Each part has its own `data-look`, so its own colors. */
export function LookPicture({ looks }: { looks: readonly Look[] }) {
  return (
    <span className="look-picture">
      {looks.map((look) => (
        <span key={look} className="look-page" data-look={look}>
          <Lines />
          {["first", "second"].map((card) => (
            <span key={card} className="look-card">
              <Lines />
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

const Lines = () => (
  <>
    <i />
    <i />
  </>
);
