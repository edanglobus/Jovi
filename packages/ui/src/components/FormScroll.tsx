// What scrolls on a page with a form, and its button under it. The button stays over the keyboard, and the field
// being typed in stays in sight, without the page changing its size. Moves: ../use-steady-form.ts
import {
  type ComponentProps,
  type ComponentRef,
  type ReactNode,
  type RefObject,
  useRef,
} from "react";
import { Animated, ScrollView, View } from "react-native";
import { FieldFocus } from "../field-focus";
import { useSteadyForm } from "../use-steady-form";

export type FormScrollProps = Pick<
  ComponentProps<typeof ScrollView>,
  "className" | "style" | "contentContainerStyle" | "nestedScrollEnabled" | "keyboardDismissMode"
> & {
  children: ReactNode;
  /** With its own color: what scrolls goes behind it while the keyboard is up. */
  footer?: ReactNode;
  /** The part of the footer that is the phone's home bar. */
  bottomInset: number;
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null> | undefined;
};

export function FormScroll({
  children,
  footer,
  bottomInset,
  scrollRef,
  ...scrollView
}: FormScrollProps) {
  const own = useRef<ComponentRef<typeof ScrollView>>(null);
  const scroll = scrollRef ?? own;
  const hasFooter = footer !== undefined && footer !== null && footer !== false;
  const form = useSteadyForm({ hasFooter, bottomInset, scroll });
  return (
    <FieldFocus value={form.showField}>
      <ScrollView
        {...scrollView}
        {...form.scrollProps}
        ref={scroll}
        // A button works at the first press while typing.
        keyboardShouldPersistTaps="handled"
        // The form does it, with and without a button: an iPhone keeps its own room when this is turned off.
        automaticallyAdjustKeyboardInsets={false}
      >
        <View ref={form.content} collapsable={false}>
          {children}
        </View>
        <View style={{ height: form.room }} />
      </ScrollView>
      {hasFooter ? <Animated.View style={form.footerStyle}>{footer}</Animated.View> : null}
    </FieldFocus>
  );
}
