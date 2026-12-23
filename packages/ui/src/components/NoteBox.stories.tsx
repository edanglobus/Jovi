// Phone NoteBox (design/v4/invite-tech/phone-invite-whatsapp.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { NoteBox } from "./NoteBox";

const meta: Meta = {
  title: "Phone/NoteBox",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=392-6518",
  },
};
export default meta;

export const Message: StoryObj = {
  render: () => (
    <NoteBox title="Message, ready to send">
      Bright Home Services invited you to join the team on Servlex: your join link
    </NoteBox>
  ),
};
