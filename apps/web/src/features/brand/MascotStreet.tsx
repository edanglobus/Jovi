import type { StreetScene } from "@jovi/shared";
import type { CSSProperties, ReactNode } from "react";
import { BehindTitle, SmallBehindTitle } from "./BehindTitle";
import { pictures } from "./Mascot";
import { streetPictures } from "./street-pictures";
import "./street.css";

/** From the first house to the street's end, and to the mascot's far side. */
const SIZES = { width: 750, needs: 290 };

/** The mascot's street behind a page's header (the `<header>` inside). */
export function MascotStreet({ sky, pose, children }: StreetScene & { children: ReactNode }) {
  return (
    <BehindTitle {...SIZES} picture={(place) => <Street sky={sky} pose={pose} place={place} />}>
      {children}
    </BehindTitle>
  );
}

/** The same street, small, for the picture of a page. */
export function SmallMascotStreet({ sky, pose }: StreetScene) {
  return (
    <SmallBehindTitle>
      <Street sky={sky} pose={pose} place={{ start: "50%", isShort: false }} />
    </SmallBehindTitle>
  );
}

function Street({
  sky,
  pose,
  place,
}: StreetScene & {
  place: { start: CSSProperties["insetInlineStart"]; isShort: boolean; under?: number } | null;
}) {
  return (
    <>
      <img className="street-sky" src={streetPictures[sky].sky} alt="" />
      {place === null ? null : (
        <span
          className="street-houses"
          style={{ insetInlineStart: place.start, scale: place.under }}
        >
          <img
            className={place.isShort ? "fades-out" : undefined}
            src={streetPictures[sky].houses}
            alt=""
          />
          {pose ? <img className="street-mascot" src={pictures[pose]} alt="" /> : null}
        </span>
      )}
    </>
  );
}
