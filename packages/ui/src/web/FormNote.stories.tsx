// Web FormNote: gray and error (design v4 login 362:4799).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { FormNote } from "./FormNote";

const meta: Meta = {
  title: "Web/FormNote",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-4799",
  },
};
export default meta;

export const Tones: StoryObj = {
  render: () => (
    <div className="flex max-w-[400px] flex-col gap-6 bg-bg-surface p-6 font-sans">
      <FormNote>Didn't get it? Check spam, or resend in 0:24</FormNote>
      <FormNote tone="error">Too many tries. Try again in a few minutes.</FormNote>
    </div>
  ),
};
