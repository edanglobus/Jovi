// Phone FormPage (design/v4/login, Figma 362:6067): a page with one form. Back and the logo at the
// top, then the title and the fields. It scrolls when the keyboard takes the room.

import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useNewGroups } from "../group-look";
import { useColors } from "../look";
import { LINE_SHADOW } from "../shadows";
import { BackWords } from "./BackWords";
import { Icon } from "./Icon";
import type { PageInsets } from "./WelcomePage";

export type FormPageProps = {
  logo: ReactNode;
  title: string;
  subtitle?: string;
  /** After the subtitle, e.g. an "Edit" link. */
  subtitleEnd?: ReactNode;
  onBack: () => void;
  /** Back's words for a screen reader. */
  backLabel: string;
  children: ReactNode;
  /** The form's button and what belongs to it. In the Servlex look it stands at the bottom, over the keyboard. */
  footer?: ReactNode;
  insets?: PageInsets;
};

const FILL = { flex: 1 };
const HEADER = 24;
const END = 32;
const FOOT = 16;

export function FormPage(props: FormPageProps) {
  return useNewGroups() ? <OpenForm {...props} /> : <SheetForm {...props} />;
}

const NO_INSETS = { top: 0, bottom: 0 };

/** The Servlex look: the way back in words over a big title, no logo, white fields on the gray page. */
function OpenForm({
  title,
  subtitle,
  subtitleEnd,
  onBack,
  backLabel,
  children,
  footer,
  insets = NO_INSETS,
}: FormPageProps) {
  return (
    <View className="flex-1 bg-bg-page" style={{ paddingTop: insets.top }}>
      <KeyboardAvoidingView
        style={FILL}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        // The home bar's room under the button is under the keyboard then.
        keyboardVerticalOffset={footer !== undefined ? -insets.bottom : 0}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingBottom: footer !== undefined ? FOOT : insets.bottom + END,
          }}
        >
          <View className="px-5 pt-1">
            <BackWords label={backLabel} onPress={onBack} />
            <Text role="heading" className="font-sans text-large-title text-text-primary">
              {title}
            </Text>
            {subtitle || subtitleEnd ? (
              <View className="flex-row flex-wrap gap-x-1.5 pt-0.5">
                {subtitle ? (
                  <Text className="font-sans text-body text-text-secondary">{subtitle}</Text>
                ) : null}
                {subtitleEnd}
              </View>
            ) : null}
          </View>
          <View className="gap-4 px-4 pt-5">{children}</View>
        </ScrollView>
        {footer !== undefined ? (
          <View className="gap-3 px-4 pt-2" style={{ paddingBottom: insets.bottom + FOOT }}>
            {footer}
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}

function SheetForm({
  logo,
  title,
  subtitle,
  subtitleEnd,
  onBack,
  backLabel,
  children,
  footer,
  insets = { top: 0, bottom: 0 },
}: FormPageProps) {
  const colors = useColors();
  return (
    <View className="flex-1 bg-bg-surface" style={{ paddingTop: insets.top }}>
      <KeyboardAvoidingView style={FILL} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingTop: HEADER,
            paddingBottom: insets.bottom + END,
          }}
        >
          <View className="flex-row items-center px-5">
            <View className="flex-1 items-start">
              <Pressable role="button" aria-label={backLabel} onPress={onBack}>
                {({ pressed }) => (
                  <View
                    className={`size-11 items-center justify-center rounded-full border border-border-default ${pressed ? "bg-bg-selected" : "bg-bg-surface"}`}
                    style={LINE_SHADOW}
                  >
                    <Icon name="chevron-back" color={colors.text.primary} />
                  </View>
                )}
              </Pressable>
            </View>
            {logo}
            <View className="flex-1" />
          </View>
          <View className="gap-1.5 px-6 pt-8">
            <Text role="heading" className="font-sans text-heading-1 text-text-primary">
              {title}
            </Text>
            <View className="flex-row flex-wrap gap-x-1.5">
              {subtitle ? (
                <Text className="font-sans text-body text-text-tertiary">{subtitle}</Text>
              ) : null}
              {subtitleEnd}
            </View>
          </View>
          <View className="gap-5 px-6 pt-7">
            {children}
            {footer}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
