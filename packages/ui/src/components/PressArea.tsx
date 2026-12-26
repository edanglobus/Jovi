// What a person taps when it is not a Button or a ListRow: it dims while the finger is on it, so every
// tap is seen at once. The caller gives the look; a shade behind a sheet stays a plain Pressable.
import { useState } from "react";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import type { NativeProps } from "../native-props";

type DimmingProps = Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle> };
export type PressAreaProps = NativeProps<DimmingProps>;

const DIM: ViewStyle = { opacity: 0.6 };

/** For this package's components, which look by classes. */
export function DimmingPressable({ style, onPressIn, onPressOut, ...props }: DimmingProps) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      {...props}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      style={pressed && !props.disabled ? [style, DIM] : style}
    />
  );
}

/** For the app, which has no classes. */
export const PressArea = (props: PressAreaProps) => <DimmingPressable {...props} />;
