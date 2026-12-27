// A small red number on the corner of an icon (visuals/5-iphone-bell-and-new-job.png, B823).
import { Text, View } from "react-native";

const MOST = 9;

/** Not read aloud: the button or tab it sits on says it in words. */
export function CountBadge({ count }: { count: number }) {
  return (
    <View
      aria-hidden
      className="h-[18px] min-w-[18px] items-center justify-center rounded-full bg-status-danger px-1"
    >
      {/* The circle has one size, so the number can't grow. */}
      <Text
        allowFontScaling={false}
        className="font-sans text-[11px] leading-[14px] font-[600] text-bg-surface"
      >
        {count > MOST ? `${MOST}+` : count}
      </Text>
    </View>
  );
}
