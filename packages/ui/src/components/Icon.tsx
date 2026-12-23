// The phone door's Icon: Lucide (react-native-svg) behind the shared name map, the same names and
// props as @jovi/ui/web. Each icon comes from its own file: Metro does not tree-shake, so the
// package root would ship every Lucide icon.
import type { LucideIcon } from "lucide-react-native";
import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import Bell from "lucide-react-native/icons/bell";
import Bookmark from "lucide-react-native/icons/bookmark";
import Briefcase from "lucide-react-native/icons/briefcase";
import Calendar from "lucide-react-native/icons/calendar";
import Camera from "lucide-react-native/icons/camera";
import ChartColumn from "lucide-react-native/icons/chart-column";
import Check from "lucide-react-native/icons/check";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import CircleCheck from "lucide-react-native/icons/circle-check";
import Download from "lucide-react-native/icons/download";
import Ellipsis from "lucide-react-native/icons/ellipsis";
import House from "lucide-react-native/icons/house";
import Info from "lucide-react-native/icons/info";
import List from "lucide-react-native/icons/list";
import MapPin from "lucide-react-native/icons/map-pin";
import Menu from "lucide-react-native/icons/menu";
import MessageSquare from "lucide-react-native/icons/message-square";
import Minus from "lucide-react-native/icons/minus";
import Phone from "lucide-react-native/icons/phone";
import Plus from "lucide-react-native/icons/plus";
import Search from "lucide-react-native/icons/search";
import Settings from "lucide-react-native/icons/settings";
import SlidersHorizontal from "lucide-react-native/icons/sliders-horizontal";
import Sparkles from "lucide-react-native/icons/sparkles";
import TriangleExclamationPoint from "lucide-react-native/icons/triangle-exclamation-point";
import Undo2 from "lucide-react-native/icons/undo-2";
import User from "lucide-react-native/icons/user";
import Users from "lucide-react-native/icons/users";
import Wallet from "lucide-react-native/icons/wallet";
import WifiOff from "lucide-react-native/icons/wifi-off";
import X from "lucide-react-native/icons/x";
import { I18nManager } from "react-native";
import { ICON_SIZE, type IconName, type IconProps, mirrors } from "../icons/names";
import { colors } from "../tokens";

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
};

const MIRROR = { transform: [{ scaleX: -1 }] };

/** Decorative: the button or row around it carries the meaning for screen readers. */
export function Icon({ name, size = ICON_SIZE, color = colors.ink }: IconProps) {
  const Glyph = GLYPHS[name];
  // Boolean(): react-native-web leaves isRTL undefined.
  const turn = mirrors(name) && Boolean(I18nManager.isRTL);
  return (
    <Glyph
      size={size}
      color={color}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={turn ? MIRROR : undefined}
    />
  );
}
