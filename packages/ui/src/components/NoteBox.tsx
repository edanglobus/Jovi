// Phone NoteBox (design/v4/invite-tech/phone-invite-whatsapp.png): words to look at before a press,
// like the message that goes out, in a calm gray box.
import { Text, View } from "react-native";

export type NoteBoxProps = {
  title: string;
  /** The words. */
  children: string;
};

export function NoteBox({ title, children }: NoteBoxProps) {
  return (
    <View className="gap-1 rounded-card bg-bg-page px-3.5 py-3">
      <Text className="font-sans text-body-small font-[500] text-text-secondary">{title}</Text>
      <Text className="font-sans text-body-small text-text-primary">{children}</Text>
    </View>
  );
}
