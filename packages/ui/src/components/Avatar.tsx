// Phone Avatar (Figma 287:36): initials on a soft tint, the same as the web's for a name.
// The doors may not import each other, so the two rules are written again; a test compares them.
import { Text, View, type ViewProps } from "react-native";
import type { NativeProps } from "../native-props";

export type AvatarSize = "sm" | "md" | "lg";

export type AvatarProps = Omit<NativeProps<ViewProps>, "children"> & {
  /** The person's name: read aloud, and its first letters are shown. */
  name: string;
  /** sm 24, md 32, lg 40. */
  size?: AvatarSize;
};

const SIZES: Record<AvatarSize, { box: string; text: string }> = {
  sm: { box: "size-6", text: "text-[10px] font-[600]" },
  md: { box: "size-8", text: "text-caption font-[600]" },
  lg: { box: "size-10", text: "text-label" },
};

type Tint = { box: string; text: string };

// No red: it reads as an error.
const NEUTRAL: Tint = { box: "bg-bg-selected", text: "text-text-secondary" };
const TINTS: readonly Tint[] = [
  NEUTRAL,
  { box: "bg-status-info-bg", text: "text-status-info" },
  { box: "bg-status-success-bg", text: "text-status-success" },
  { box: "bg-status-warning-bg", text: "text-status-warning" },
];

/** First letters of the first two words: "Dana Rosen" -> "DR". */
function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toUpperCase();
}

function tintOf(name: string): Tint {
  let sum = 0;
  for (const char of name) sum += char.codePointAt(0) ?? 0;
  return TINTS[sum % TINTS.length] ?? NEUTRAL;
}

export function Avatar({ name, size = "md", ...props }: AvatarProps) {
  const shape = SIZES[size];
  const tint = tintOf(name);
  return (
    <View
      {...props}
      accessible
      role="img"
      aria-label={name}
      className={`shrink-0 items-center justify-center rounded-full ${shape.box} ${tint.box}`}
    >
      {/* The circle does not grow, so its letters don't either; the name is read aloud. */}
      <Text aria-hidden allowFontScaling={false} className={`font-sans ${shape.text} ${tint.text}`}>
        {initials(name)}
      </Text>
    </View>
  );
}
