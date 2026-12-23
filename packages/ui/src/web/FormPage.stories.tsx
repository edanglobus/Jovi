// Web FormPage: a form and a panel beside it (design v4 login 362:4799).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { figure, mark } from "../../testing/story-pictures";
import { Button } from "./Button";
import { FormPage } from "./FormPage";
import { Input } from "./Input";
import { Logo } from "./Logo";
import { TextLink } from "./TextLink";

const meta: Meta = {
  title: "Web/FormPage",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-4799",
  },
};
export default meta;

export const Page: StoryObj = {
  render: () => (
    <FormPage
      logo={<Logo label="Servlex" mark={mark.uri} />}
      title="Reset your password"
      subtitle="We email a code to the address on your account."
      foot={<TextLink href="#privacy">Privacy</TextLink>}
      aside={<div className="w-full rounded-[28px] bg-bg-selected" />}
    >
      <form>
        <Input label="Email or username" size="lg" />
        <Button size="xl">Email me a code</Button>
        <TextLink align="center">Back to log in</TextLink>
      </form>
    </FormPage>
  ),
};

export const SmallScreen: StoryObj = { ...Page, tags: ["small-screen"] };

export const SmallScreenWithPicture: StoryObj = {
  render: () => (
    <FormPage
      logo={<Logo label="Servlex" mark={mark.uri} />}
      title="Welcome back"
      subtitle="Log in to see where the day stands."
      smallPicture={<img src={figure.uri} alt="" width={200} height={160} />}
    >
      <form>
        <Input label="Email or username" size="lg" />
        <Button size="xl">Log in</Button>
      </form>
    </FormPage>
  ),
  tags: ["small-screen"],
};
