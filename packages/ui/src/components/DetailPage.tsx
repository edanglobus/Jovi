// Phone DetailPage (design/v4/ux-review/phone-tech-job.png): a page about one thing, opened from a list.
// Back and a short title at the top, what scrolls, and a bar at the bottom for the one main button.
import { lineMark } from "@jovi/shared";
import type { ReactNode } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { useColors } from "../look";
import { useRoomy } from "../use-roomy";
import { Icon } from "./Icon";
import { footerRoom, PageFooter } from "./PageFooter";
import { TabPage } from "./TabPage";
import type { PageInsets } from "./WelcomePage";

export type DetailPageProps = {
  title: string;
  /** Under the title, in the Servlex look only. */
  line?: string | undefined;
  /** In the Servlex look only: red words under the title ("Not paid yet"). */
  isLineLate?: boolean;
  /** In the Servlex look only: across from the way back (a TextLink). */
  backEnd?: ReactNode;
  onBack: () => void;
  backLabel: string;
  /** Scrolls. */
  children: ReactNode;
  /** Stays in place under it. Nothing to show: leave it out, and there is no bar. */
  footer?: ReactNode;
  /** Room of the phone's status bar and home bar, from the app's safe area. */
  insets: PageInsets;
};

export function DetailPage({ line, isLineLate = false, backEnd, ...props }: DetailPageProps) {
  const extra = { line, isLineLate, backEnd };
  return useNewGroups() ? <NewDetailPage {...props} {...extra} /> : <OldDetailPage {...props} />;
}

/** What scrolls ends over the part that fades under the floating button. */
const FADE_ROOM = 8;

/** In the Servlex look its title is large, as on every page. */
function NewDetailPage({
  title,
  line,
  isLineLate = false,
  backEnd,
  onBack,
  backLabel,
  children,
  footer,
  insets,
}: DetailPageProps) {
  const hasFooter = footer !== undefined;
  return (
    <TabPage
      title={title}
      {...(line && { subtitle: line })}
      isSubtitleLate={isLineLate}
      back={{ label: backLabel, onPress: onBack }}
      backEnd={backEnd}
      topInset={insets.top}
      footer={
        hasFooter ? (
          <PageFooter isFloating bottomInset={insets.bottom}>
            {footer}
          </PageFooter>
        ) : undefined
      }
    >
      <ScrollView
        className="flex-1"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: footerRoom(hasFooter ? FADE_ROOM : insets.bottom) }}
      >
        <View className="gap-4">{children}</View>
      </ScrollView>
    </TabPage>
  );
}

function OldDetailPage({
  title,
  onBack,
  backLabel,
  children,
  footer,
  insets,
}: Omit<DetailPageProps, "line" | "isLineLate" | "backEnd">) {
  const colors = useColors();
  // Centered between two equal sides; with large text the sides keep the width they need.
  const side = useRoomy() ? "flex-1" : "flex-none";
  const hasFooter = footer !== undefined;
  return (
    <View className="flex-1 bg-bg-page" style={{ paddingTop: insets.top }}>
      <View className="min-h-11 flex-row items-center justify-between gap-3 px-4">
        <View className={`items-start ${side}`}>
          <Pressable role="button" aria-label={backLabel} onPress={onBack}>
            {({ pressed }) => (
              <View
                className={`min-h-11 min-w-11 flex-row items-center gap-1 ${pressed ? "opacity-60" : "opacity-100"}`}
              >
                <Icon name="chevron-back" color={colors.text.link} />
                <Text className="shrink font-sans text-body text-text-link">{backLabel}</Text>
              </View>
            )}
          </Pressable>
        </View>
        <Text role="heading" className="shrink font-sans text-body font-[600] text-text-primary">
          {`${lineMark(title)}${title}`}
        </Text>
        <View className={side} />
      </View>
      <ScrollView
        className="flex-1"
        // A field stays over the keyboard, and a button works at the first press while typing.
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingBottom: hasFooter ? footerRoom(0) : footerRoom(insets.bottom),
        }}
      >
        <View className="gap-4 px-4 pt-2">{children}</View>
      </ScrollView>
      {hasFooter ? <PageFooter bottomInset={insets.bottom}>{footer}</PageFooter> : null}
    </View>
  );
}
