import { MASCOT_WITH_APP } from "@jovi/shared";
import { pictures } from "./Mascot";

/** The mascot waving with a hand on a phone that shows the app, one wide picture. Decoration only. */
export function MascotWithApp() {
  return (
    <img src={pictures["with-app"]} alt="" {...MASCOT_WITH_APP} loading="lazy" decoding="async" />
  );
}
