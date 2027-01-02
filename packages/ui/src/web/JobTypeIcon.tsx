// The icon of a trade or a job type (B471). Apart from Icon, which is in the web's first load: only
// pages that load on demand may use this.
import type { LucideIcon } from "lucide-react";
import AirVent from "lucide-react/icons/air-vent";
import Building from "lucide-react/icons/building";
import Car from "lucide-react/icons/car";
import CookingPot from "lucide-react/icons/cooking-pot";
import Droplets from "lucide-react/icons/droplets";
import Ellipsis from "lucide-react/icons/ellipsis";
import Fan from "lucide-react/icons/fan";
import Faucet from "lucide-react/icons/faucet";
import Flame from "lucide-react/icons/flame";
import House from "lucide-react/icons/house";
import KeyRound from "lucide-react/icons/key-round";
import KeySquare from "lucide-react/icons/key-square";
import Lightbulb from "lucide-react/icons/lightbulb";
import Lock from "lucide-react/icons/lock";
import Megaphone from "lucide-react/icons/megaphone";
import Microwave from "lucide-react/icons/microwave";
import Plug from "lucide-react/icons/plug";
import Refrigerator from "lucide-react/icons/refrigerator";
import Snowflake from "lucide-react/icons/snowflake";
import Tag from "lucide-react/icons/tag";
import Thermometer from "lucide-react/icons/thermometer";
import Toilet from "lucide-react/icons/toilet";
import Vault from "lucide-react/icons/vault";
import Warehouse from "lucide-react/icons/warehouse";
import WashingMachine from "lucide-react/icons/washing-machine";
import Wrench from "lucide-react/icons/wrench";
import Zap from "lucide-react/icons/zap";
import type { JobTypeIconName } from "../icons/job-type-names";
import { ICON_SIZE, type IconProps } from "../icons/names";

export type { JobTypeIconName };

const GLYPHS: Record<JobTypeIconName, LucideIcon> = {
  home: House,
  more: Ellipsis,
  droplets: Droplets,
  faucet: Faucet,
  toilet: Toilet,
  flame: Flame,
  zap: Zap,
  plug: Plug,
  lightbulb: Lightbulb,
  fan: Fan,
  "air-vent": AirVent,
  snowflake: Snowflake,
  thermometer: Thermometer,
  garage: Warehouse,
  washer: WashingMachine,
  fridge: Refrigerator,
  stove: CookingPot,
  microwave: Microwave,
  car: Car,
  building: Building,
  key: KeyRound,
  lock: Lock,
  "car-key": KeySquare,
  safe: Vault,
  wrench: Wrench,
  tag: Tag,
  megaphone: Megaphone,
};

/** Decorative: the name next to it carries the meaning. Takes the text color. */
export function JobTypeIcon({
  name,
  size = ICON_SIZE,
  color = "currentColor",
}: IconProps<JobTypeIconName>) {
  const Glyph = GLYPHS[name];
  return <Glyph size={size} color={color} aria-hidden="true" focusable="false" />;
}
