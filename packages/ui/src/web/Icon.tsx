// The web door's Icon: Lucide behind the shared name map. Each icon comes from its own file, so
// only mapped icons ship (names.test.ts builds this file and counts them).
import type { LucideIcon } from "lucide-react";
import AirVent from "lucide-react/icons/air-vent";
import ArrowUpRight from "lucide-react/icons/arrow-up-right";
import Bell from "lucide-react/icons/bell";
import Bookmark from "lucide-react/icons/bookmark";
import Briefcase from "lucide-react/icons/briefcase";
import Building from "lucide-react/icons/building";
import Calendar from "lucide-react/icons/calendar";
import Camera from "lucide-react/icons/camera";
import Car from "lucide-react/icons/car";
import ChartColumn from "lucide-react/icons/chart-column";
import Check from "lucide-react/icons/check";
import ChevronLeft from "lucide-react/icons/chevron-left";
import ChevronRight from "lucide-react/icons/chevron-right";
import CircleCheck from "lucide-react/icons/circle-check";
import CookingPot from "lucide-react/icons/cooking-pot";
import Download from "lucide-react/icons/download";
import Droplets from "lucide-react/icons/droplets";
import Ellipsis from "lucide-react/icons/ellipsis";
import Fan from "lucide-react/icons/fan";
import Faucet from "lucide-react/icons/faucet";
import Flame from "lucide-react/icons/flame";
import House from "lucide-react/icons/house";
import Info from "lucide-react/icons/info";
import KeyRound from "lucide-react/icons/key-round";
import KeySquare from "lucide-react/icons/key-square";
import Lightbulb from "lucide-react/icons/lightbulb";
import List from "lucide-react/icons/list";
import Lock from "lucide-react/icons/lock";
import MapPin from "lucide-react/icons/map-pin";
import Menu from "lucide-react/icons/menu";
import MessageSquare from "lucide-react/icons/message-square";
import Microwave from "lucide-react/icons/microwave";
import Minus from "lucide-react/icons/minus";
import Phone from "lucide-react/icons/phone";
import Plug from "lucide-react/icons/plug";
import Plus from "lucide-react/icons/plus";
import Refrigerator from "lucide-react/icons/refrigerator";
import Search from "lucide-react/icons/search";
import Settings from "lucide-react/icons/settings";
import SlidersHorizontal from "lucide-react/icons/sliders-horizontal";
import Snowflake from "lucide-react/icons/snowflake";
import Sparkles from "lucide-react/icons/sparkles";
import Thermometer from "lucide-react/icons/thermometer";
import Toilet from "lucide-react/icons/toilet";
import TriangleExclamationPoint from "lucide-react/icons/triangle-exclamation-point";
import Undo2 from "lucide-react/icons/undo-2";
import User from "lucide-react/icons/user";
import Users from "lucide-react/icons/users";
import Vault from "lucide-react/icons/vault";
import Wallet from "lucide-react/icons/wallet";
import Warehouse from "lucide-react/icons/warehouse";
import WashingMachine from "lucide-react/icons/washing-machine";
import WifiOff from "lucide-react/icons/wifi-off";
import Wrench from "lucide-react/icons/wrench";
import X from "lucide-react/icons/x";
import Zap from "lucide-react/icons/zap";
import { ICON_SIZE, type IconName, type IconProps, mirrors } from "../icons/names";

export type { IconName, IconProps };

const GLYPHS: Record<IconName, LucideIcon> = {
  home: House,
  calendar: Calendar,
  list: List,
  users: Users,
  user: User,
  wallet: Wallet,
  chart: ChartColumn,
  settings: Settings,
  "chevron-back": ChevronLeft,
  "chevron-forward": ChevronRight,
  info: Info,
  warning: TriangleExclamationPoint,
  check: Check,
  "circle-check": CircleCheck,
  "wifi-off": WifiOff,
  x: X,
  plus: Plus,
  minus: Minus,
  search: Search,
  sliders: SlidersHorizontal,
  download: Download,
  bell: Bell,
  sparkle: Sparkles,
  bookmark: Bookmark,
  undo: Undo2,
  more: Ellipsis,
  briefcase: Briefcase,
  menu: Menu,
  message: MessageSquare,
  phone: Phone,
  map: MapPin,
  "arrow-up-right": ArrowUpRight,
  camera: Camera,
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
};

/** Decorative: the button or text next to it carries the meaning. Takes the text color. */
export function Icon({ name, size = ICON_SIZE, color = "currentColor" }: IconProps) {
  const Glyph = GLYPHS[name];
  return (
    <Glyph
      size={size}
      color={color}
      aria-hidden="true"
      focusable="false"
      className={mirrors(name) ? "rtl:-scale-x-100" : undefined}
    />
  );
}
