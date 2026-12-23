// Phone Segmented: free, disabled and none picked (design/v4/ux-review/phone-new-job.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { space } from "../tokens";
import { Segmented } from "./Segmented";

const meta: Meta = {
  title: "Phone/Segmented",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

const WHEN = [
  { value: "now", label: "Now" },
  { value: "later", label: "Later today" },
  { value: "day", label: "Pick a day" },
] as const;
const RANGE = [
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
] as const;

const SEND_BY = [
  { value: "text", label: "Text" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
] as const;

const WHO = [
  { value: "all", label: "All free techs" },
  { value: "assign", label: "One tech" },
  { value: "self", label: "Me" },
] as const;

/** The pick is somewhere else ("Decide later"). */
export const NonePicked: StoryObj = {
  render: () => <Segmented label="Who gets it" options={WHO} value={null} field />,
};

export const States: StoryObj = {
  render: () => (
    <View style={{ gap: space.md }}>
      <Segmented label="When" options={WHEN} defaultValue="now" />
      <Segmented label="Range" options={RANGE} defaultValue="month" disabled />
    </View>
  ),
};

/** design/v4/invite-tech/phone-invite-whatsapp.png */
export const Field: StoryObj = {
  render: () => <Segmented field label="Send it by" options={SEND_BY} defaultValue="whatsapp" />,
};
