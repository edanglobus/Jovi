import mascot from "./assets/objects/hmm.webp";
import doors from "./assets/objects/lost.webp";
import "./lost-scene.css";

/** Three doors, 4 0 4, and the mascot with an address that is none of them. Decoration only. */
export function LostScene() {
  return (
    <div className="lost-scene" aria-hidden="true">
      <img src={doors} alt="" width={1368} height={720} className="lost-doors" />
      <img src={mascot} alt="" width={600} height={467} className="lost-mascot" />
    </div>
  );
}
