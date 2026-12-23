// Phone SheetPage (design/v4/ux-review/phone-assign-tech.png, phone-new-job.png): the inside of a route
// that opens as a native sheet. The phone draws the sheet, so drag, escape and Reduce Motion are its own.
import { type ReactNode, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

export type SheetPageProps = {
  title: string;
  /** A short state across from the title ("Draft saved"). */
  titleEnd?: string | undefined;
  /** One line under the title. */
  subtitle?: string;
  children: ReactNode;
  /** A calm line under the content. */
  note?: string;
  /** Stays under the content while it scrolls, and over the keyboard: the main button. */
  footer?: ReactNode;
  /** Room of the phone's home bar, from the app's safe area. */
  bottomInset: number;
};

const END = 16;
const FILL = { flex: 1 } as const;

export function SheetPage({
  title,
  titleEnd,
  subtitle,
  children,
  note,
  footer,
  bottomInset,
}: SheetPageProps) {
  const room = bottomInset + END;
  const content = (
    // Nested: Android's sheet would take the drag. "handled": a button works at the first press while typing.
    <ScrollView
      nestedScrollEnabled
      keyboardShouldPersistTaps="handled"
      className="flex-1 bg-bg-surface"
      contentContainerStyle={{ paddingBottom: footer ? END : room }}
    >
      <View className="gap-4 px-4 pt-6">
        <View className="gap-0.5">
          <View className="flex-row flex-wrap items-center justify-between gap-x-4">
            <Text role="heading" className="font-sans text-heading-2 text-text-primary">
              {title}
            </Text>
            {titleEnd ? (
              <Text className="font-sans text-body-small text-text-tertiary">{titleEnd}</Text>
            ) : null}
          </View>
          {subtitle ? (
            <Text className="font-sans text-body-small text-text-tertiary">{subtitle}</Text>
          ) : null}
        </View>
        {children}
        {note ? <Text className="font-sans text-body-small text-text-tertiary">{note}</Text> : null}
      </View>
    </ScrollView>
  );
  if (!footer) return content;
  return (
    <OverKeyboard bottomInset={bottomInset}>
      {content}
      <View className="gap-2 bg-bg-surface px-4 pt-3" style={{ paddingBottom: room }}>
        {footer}
      </View>
    </OverKeyboard>
  );
}

/** Lifts what is in it over an iPhone's keyboard; Android makes the window smaller itself. */
function OverKeyboard({ bottomInset, children }: { bottomInset: number; children: ReactNode }) {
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
