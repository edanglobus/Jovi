// The phone door's Icon: Lucide (react-native-svg) behind the shared name map, the same names and
// props as @jovi/ui/web. Each icon comes from its own file: Metro does not tree-shake, so the
// package root would ship every Lucide icon.
import type { LucideIcon } from "lucide-react-native";
import AirVent from "lucide-react-native/icons/air-vent";
import ArrowLeftRight from "lucide-react-native/icons/arrow-left-right";
import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import Bell from "lucide-react-native/icons/bell";
import Bookmark from "lucide-react-native/icons/bookmark";
import Briefcase from "lucide-react-native/icons/briefcase";
import Building from "lucide-react-native/icons/building";
import Calendar from "lucide-react-native/icons/calendar";
import Camera from "lucide-react-native/icons/camera";
import Car from "lucide-react-native/icons/car";
import ChartColumn from "lucide-react-native/icons/chart-column";
import Check from "lucide-react-native/icons/check";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Clock from "lucide-react-native/icons/clock";
import CookingPot from "lucide-react-native/icons/cooking-pot";
import Copy from "lucide-react-native/icons/copy";
import Download from "lucide-react-native/icons/download";
import Droplets from "lucide-react-native/icons/droplets";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import EllipsisVertical from "lucide-react-native/icons/ellipsis-vertical";
import Fan from "lucide-react-native/icons/fan";
import Faucet from "lucide-react-native/icons/faucet";
import Flame from "lucide-react-native/icons/flame";
import House from "lucide-react-native/icons/house";
import Info from "lucide-react-native/icons/info";
import KeyRound from "lucide-react-native/icons/key-round";
import KeySquare from "lucide-react-native/icons/key-square";
import Lightbulb from "lucide-react-native/icons/lightbulb";
import Link from "lucide-react-native/icons/link";
import List from "lucide-react-native/icons/list";
import ListChecks from "lucide-react-native/icons/list-checks";
import Lock from "lucide-react-native/icons/lock";
import Mail from "lucide-react-native/icons/mail";
import MapPin from "lucide-react-native/icons/map-pin";
import Megaphone from "lucide-react-native/icons/megaphone";
import Menu from "lucide-react-native/icons/menu";
import MessageCircle from "lucide-react-native/icons/message-circle";
import MessageSquare from "lucide-react-native/icons/message-square";
import Microwave from "lucide-react-native/icons/microwave";
import Minus from "lucide-react-native/icons/minus";
import Navigation from "lucide-react-native/icons/navigation";
import Pencil from "lucide-react-native/icons/pencil";
import Phone from "lucide-react-native/icons/phone";
import Plug from "lucide-react-native/icons/plug";
import Plus from "lucide-react-native/icons/plus";
import Receipt from "lucide-react-native/icons/receipt-text";
import Refrigerator from "lucide-react-native/icons/refrigerator";
import Search from "lucide-react-native/icons/search";
import Settings from "lucide-react-native/icons/settings";
import SlidersHorizontal from "lucide-react-native/icons/sliders-horizontal";
import Snowflake from "lucide-react-native/icons/snowflake";
import Sparkles from "lucide-react-native/icons/sparkles";
import Tag from "lucide-react-native/icons/tag";
import Thermometer from "lucide-react-native/icons/thermometer";
import Toilet from "lucide-react-native/icons/toilet";
import TriangleExclamationPoint from "lucide-react-native/icons/triangle-exclamation-point";
import Undo2 from "lucide-react-native/icons/undo-2";
import User from "lucide-react-native/icons/user";
import UserPlus from "lucide-react-native/icons/user-plus";
import Users from "lucide-react-native/icons/users";
import Vault from "lucide-react-native/icons/vault";
import Wallet from "lucide-react-native/icons/wallet";
import Warehouse from "lucide-react-native/icons/warehouse";
import WashingMachine from "lucide-react-native/icons/washing-machine";
import WifiOff from "lucide-react-native/icons/wifi-off";
import Wrench from "lucide-react-native/icons/wrench";
import X from "lucide-react-native/icons/x";
import Zap from "lucide-react-native/icons/zap";
import { I18nManager } from "react-native";
import type { JobTypeIconName } from "../icons/job-type-names";
import { ICON_SIZE, type IconName, type IconProps, mirrors } from "../icons/names";
import { useColors } from "../look";

export type { IconName, IconProps };

/** The phone draws both maps: only the web has a first load to guard (B471). */
const GLYPHS: Record<IconName | JobTypeIconName, LucideIcon> = {
  home: House,
  calendar: Calendar,
  list: List,
  "list-checks": ListChecks,
  "user-plus": UserPlus,
  users: Users,
  user: User,
  wallet: Wallet,
  receipt: Receipt,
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
  "more-vertical": EllipsisVertical,
  briefcase: Briefcase,
  menu: Menu,
  message: MessageSquare,
  phone: Phone,
  map: MapPin,
  directions: Navigation,
  "arrow-up-right": ArrowUpRight,
  camera: Camera,
  chat: MessageCircle,
  mail: Mail,
  link: Link,
  clock: Clock,
  copy: Copy,
  pencil: Pencil,
  swap: ArrowLeftRight,
  tag: Tag,
  megaphone: Megaphone,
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

const MIRROR = { transform: [{ scaleX: -1 }] };

/** Decorative: the button or row around it carries the meaning for screen readers. */
export function Icon({ name, size = ICON_SIZE, color }: IconProps<IconName | JobTypeIconName>) {
  const colors = useColors();
  const Glyph = GLYPHS[name];
  // Boolean(): react-native-web leaves isRTL undefined.
  const turn = mirrors(name) && Boolean(I18nManager.isRTL);
  return (
    <Glyph
      size={size}
      color={color ?? colors.legacy.ink}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={turn ? MIRROR : undefined}
    />
  );
}
