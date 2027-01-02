// The web door's Icon: Lucide behind the shared name map. Each icon comes from its own file, so
// only mapped icons ship (names.test.ts builds this file and counts them).
import type { LucideIcon } from "lucide-react";
import ArrowLeftRight from "lucide-react/icons/arrow-left-right";
import ArrowUpRight from "lucide-react/icons/arrow-up-right";
import Bell from "lucide-react/icons/bell";
import Bookmark from "lucide-react/icons/bookmark";
import Briefcase from "lucide-react/icons/briefcase";
import Calendar from "lucide-react/icons/calendar";
import Camera from "lucide-react/icons/camera";
import ChartColumn from "lucide-react/icons/chart-column";
import Check from "lucide-react/icons/check";
import ChevronLeft from "lucide-react/icons/chevron-left";
import ChevronRight from "lucide-react/icons/chevron-right";
import CircleCheck from "lucide-react/icons/circle-check";
import Clock from "lucide-react/icons/clock";
import Copy from "lucide-react/icons/copy";
import Download from "lucide-react/icons/download";
import Ellipsis from "lucide-react/icons/ellipsis";
import House from "lucide-react/icons/house";
import Info from "lucide-react/icons/info";
import Link from "lucide-react/icons/link";
import List from "lucide-react/icons/list";
import ListChecks from "lucide-react/icons/list-checks";
import Mail from "lucide-react/icons/mail";
import MapPin from "lucide-react/icons/map-pin";
import Megaphone from "lucide-react/icons/megaphone";
import Menu from "lucide-react/icons/menu";
import MessageCircle from "lucide-react/icons/message-circle";
import MessageSquare from "lucide-react/icons/message-square";
import Minus from "lucide-react/icons/minus";
import Navigation from "lucide-react/icons/navigation";
import Pencil from "lucide-react/icons/pencil";
import Phone from "lucide-react/icons/phone";
import Plus from "lucide-react/icons/plus";
import Receipt from "lucide-react/icons/receipt-text";
import Search from "lucide-react/icons/search";
import Settings from "lucide-react/icons/settings";
import SlidersHorizontal from "lucide-react/icons/sliders-horizontal";
import Sparkles from "lucide-react/icons/sparkles";
import Tag from "lucide-react/icons/tag";
import TriangleExclamationPoint from "lucide-react/icons/triangle-exclamation-point";
import Undo2 from "lucide-react/icons/undo-2";
import User from "lucide-react/icons/user";
import UserPlus from "lucide-react/icons/user-plus";
import Users from "lucide-react/icons/users";
import Wallet from "lucide-react/icons/wallet";
import WifiOff from "lucide-react/icons/wifi-off";
import X from "lucide-react/icons/x";
import { ICON_SIZE, type IconName, type IconProps, mirrors } from "../icons/names";

export type { IconName, IconProps };

const GLYPHS: Record<IconName, LucideIcon> = {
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
