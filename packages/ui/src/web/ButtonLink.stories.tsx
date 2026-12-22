// Web ButtonLink: every look and size (Figma 334:3648, design/v4/ux-review/web-today.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ButtonLink } from "./ButtonLink";

const meta: Meta = {
  title: "Web/ButtonLink",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=334-3648",
  },
};
export default meta;

export const Variants: StoryObj = {
  render: () => (
    <div className="flex flex-wrap items-center gap-4 bg-bg-page p-6 font-sans">
      <ButtonLink href="#assign">Assign</ButtonLink>
      <ButtonLink href="#review" variant="secondary" size="sm">
        Review
      </ButtonLink>
      <ButtonLink href="tel:+15551112222" variant="tertiary" size="sm" aria-label="Call Dani">
        Call
      </ButtonLink>
      <ButtonLink href="#new" icon="plus" size="xl">
        New job
      </ButtonLink>
    </div>
  ),
};
