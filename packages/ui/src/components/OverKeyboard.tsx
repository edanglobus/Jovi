// The main button of a sheet stays over the keyboard while the person types.
import { type ReactNode, useState } from "react";
import { KeyboardAvoidingView, Platform, useWindowDimensions, View } from "react-native";

const FILL = { flex: 1 } as const;

/** Lifts what is in it over an iPhone's keyboard; Android makes the window smaller itself. */
export function OverKeyboard({
  bottomInset,
  children,
}: {
  bottomInset: number;
  children: ReactNode;
}) {
  const window = useWindowDimensions();
  const [height, setHeight] = useState(window.height);
  return (
    <View style={FILL} onLayout={(event) => setHeight(event.nativeEvent.layout.height)}>
      <KeyboardAvoidingView
        style={FILL}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        // It counts from the window's top, but a sheet starts lower. The home bar's room is under the keyboard.
        keyboardVerticalOffset={window.height - height - bottomInset}
      >
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}
