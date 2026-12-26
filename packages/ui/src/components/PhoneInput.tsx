// Phone PhoneInput (B621): Input that writes a US number as 718-555-0142 while it is typed or pasted.
// With `countries` the country's code stands before the number and opens the list of countries.

import { joinPhone, splitPhone, typedPhone } from "@jovi/shared";
import { useState } from "react";
import { I18nManager, Text, View } from "react-native";
import { useColors } from "../look";
import { CountrySheet, type CountryWords } from "./CountrySheet";
import { Icon } from "./Icon";
import { Input, type InputProps } from "./Input";
import { DimmingPressable } from "./PressArea";

export type PhoneInputProps = Omit<
  InputProps,
  "keyboardType" | "ltr" | "onChangeText" | "start"
> & {
  onChangeText: (value: string) => void;
  /** Numbers of every country. The value then may be "+972 50-123-4567"; a US one has no code. */
  countries?: CountryWords;
};

export function PhoneInput({ onChangeText, countries, ...props }: PhoneInputProps) {
  if (countries) {
    return <AnyCountry {...props} onChangeText={onChangeText} countries={countries} />;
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

type AnyCountryProps = PhoneInputProps & { countries: CountryWords };

function AnyCountry({ onChangeText, countries, value = "", ...props }: AnyCountryProps) {
  const [open, setOpen] = useState(false);
  const { code, number } = splitPhone(value);
  return (
    <>
      <Input
        {...props}
        value={number}
        keyboardType="phone-pad"
        ltr
        onChangeText={(text) => onChangeText(joinPhone(code, text))}
        start={
          <CodeButton
            code={code}
            label={countries.label}
            disabled={props.disabled ?? false}
            onPress={() => setOpen(true)}
          />
        }
      />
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

type CodeButtonProps = { code: string; label: string; disabled: boolean; onPress: () => void };

function CodeButton({ code, label, disabled, onPress }: CodeButtonProps) {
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
      className="min-h-11 flex-row items-center gap-1 border-e border-border-default ps-4 pe-2.5"
    >
      <Text className="font-sans text-[16px] text-text-primary">{`+${code}`}</Text>
      <View aria-hidden style={{ transform: [{ rotate: turn }] }}>
        <Icon name="chevron-forward" size={16} color={colors.fg.icon} />
      </View>
    </DimmingPressable>
  );
}
