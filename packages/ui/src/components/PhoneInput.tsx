// Phone PhoneInput (B621): Input that writes a US number as 718-555-0142 while it is typed or pasted.
// With `countries` the country's code stands before the number and opens the list of countries.

import { joinPhone, splitPhone, typedPhone } from "@jovi/shared";
import { useState } from "react";
import { I18nManager, Text, View } from "react-native";
import { useColors } from "../look";
import { CountrySheet, type CountryWords } from "./CountrySheet";
import { useIsFieldRow } from "./FieldCard";
import { Icon } from "./Icon";
import { Input, type InputProps } from "./Input";
import { InputRow } from "./InputRow";
import { DimmingPressable } from "./PressArea";

export type PhoneInputProps = Omit<
  InputProps,
  "keyboardType" | "ltr" | "onChangeText" | "start"
> & {
  onChangeText: (value: string) => void;
  /** Numbers of every country. The value then may be "+972 50-123-4567"; a US one has no code. */
  countries?: CountryWords;
  /** A row of a GroupCard, as an InputRow, not a box of its own. */
  isRow?: boolean;
};

export function PhoneInput({ onChangeText, countries, isRow = false, ...props }: PhoneInputProps) {
  const isInCard = useIsFieldRow();
  if (countries) {
    return <AnyCountry {...props} {...{ onChangeText, countries }} isRow={isRow || isInCard} />;
  }
  return (
    <Input
      {...props}
      keyboardType="phone-pad"
      ltr
      onChangeText={(text) => onChangeText(typedPhone(text))}
    />
  );
}

type AnyCountryProps = PhoneInputProps & { countries: CountryWords; isRow: boolean };

function AnyCountry({ onChangeText, countries, isRow, value = "", ...props }: AnyCountryProps) {
  const [open, setOpen] = useState(false);
  const { code, number } = splitPhone(value);
  const { label, error, hint, placeholder, autoComplete } = props;
  const field = {
    value: number,
    keyboardType: "phone-pad",
    ltr: true,
    onChangeText: (text: string) => onChangeText(joinPhone(code, text)),
    start: (
      <CodeButton
        code={code}
        label={countries.label}
        disabled={props.disabled ?? false}
        isRow={isRow}
        onPress={() => setOpen(true)}
      />
    ),
  } as const;
  return (
    <>
      {isRow ? (
        <InputRow icon="phone" {...{ label, error, hint, placeholder, autoComplete }} {...field} />
      ) : (
        <Input {...props} {...field} />
      )}
      <CountrySheet
        visible={open}
        code={code}
        words={countries}
        onPick={(picked) => {
          setOpen(false);
          onChangeText(joinPhone(picked, number));
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

type CodeButtonProps = {
  code: string;
  label: string;
  disabled: boolean;
  isRow: boolean;
  onPress: () => void;
};

function CodeButton({ code, label, disabled, isRow, onPress }: CodeButtonProps) {
  const colors = useColors();
  // The chevron points to the start in right-to-left, so it turns the other way to point down.
  const turn = I18nManager.isRTL ? "-90deg" : "90deg";
  return (
    <DimmingPressable
      role="button"
      aria-label={`${label}, +${code}`}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      className={`flex-row items-center gap-1 ${isRow ? "min-h-7" : "min-h-11 border-e border-border-default ps-4 pe-2.5"}`}
      hitSlop={isRow ? 8 : undefined}
    >
      <Text className="font-sans text-[16px] text-text-primary">{`+${code}`}</Text>
      <View aria-hidden style={{ transform: [{ rotate: turn }] }}>
        <Icon name="chevron-forward" size={16} color={colors.fg.icon} />
      </View>
    </DimmingPressable>
  );
}
