import { FramePlayer } from "@jovi/ui";
import { CHEER_ORDER, CHEER_SHEET } from "./mascot-cheer-order";

/**
 * The mascot when a job is closed: one jump, then he laughs and rests. The only place he moves. With
 * reduced motion he stands still. Decoration only, and nothing waits for him.
 */
export function MascotCheer({ size }: { size: number }) {
  return (
    <FramePlayer
      still={require("../../../assets/mascot-paid.webp")}
      sheet={require("../../../assets/mascot-closed.webp")}
      columns={CHEER_SHEET.columns}
      rows={CHEER_SHEET.rows}
      order={CHEER_ORDER}
      framesPerSecond={CHEER_SHEET.framesPerSecond}
      size={size}
    />
  );
}
