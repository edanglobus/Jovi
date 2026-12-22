// Phone FormPage as the log in and code screens (design/v4/login/phone-log-in*.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import type { ReactNode } from "react";
import { View } from "react-native";
import { mark } from "../../testing/story-pictures";
import { Button } from "./Button";
import { CodeBoxes } from "./CodeBoxes";
import { FormNote } from "./FormNote";
import { FormPage } from "./FormPage";
import { Input } from "./Input";
import { Logo } from "./Logo";
import { PasswordInput } from "./PasswordInput";
import { TextLink } from "./TextLink";

const meta: Meta = {
  title: "Phone/FormPage",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-6067",
  },
};
export default meta;

type PageProps = { title: string; subtitle: string; subtitleEnd?: ReactNode; children: ReactNode };

function Page(props: PageProps) {
  return (
    <View style={{ height: 640 }}>
      <FormPage
        {...props}
        logo={<Logo label="Servlex" mark={mark} />}
        onBack={() => undefined}
        backLabel="Back"
      />
    </View>
  );
}

const logIn = (error?: string) => (
  <Page title="Welcome back" subtitle="Log in to see where the day stands.">
    <Input label="Email or username" defaultValue="dana@example.com" />
    <PasswordInput
      label="Password"
      showLabel="Show"
      hideLabel="Hide"
      value={error ? "" : "secret"}
      {...(error ? { error } : {})}
      labelEnd={<TextLink role="link">Forgot password?</TextLink>}
    />
    <Button>Log in</Button>
    <View style={{ flexDirection: "row", justifyContent: "center", gap: 4 }}>
      <FormNote>New here?</FormNote>
      <TextLink role="link">Create an account</TextLink>
    </View>
  </Page>
);

export const LogIn: StoryObj = { render: () => logIn() };

export const WrongPassword: StoryObj = {
  render: () => logIn("That didn't work. Check what you typed and try again."),
};

export const Code: StoryObj = {
  render: () => (
    <Page
      title="Check your email"
      subtitle="Sent to dana@example.com"
      subtitleEnd={<TextLink role="link">Edit</TextLink>}
    >
      <CodeBoxes
        digits="482"
        onChange={() => undefined}
        hasError={false}
        editable
        accessibilityLabel="Code"
      />
      <FormNote tone="error">That code didn't work.</FormNote>
      <PasswordInput
        label="New password"
        hint="At least 10 characters."
        showLabel="Show"
        hideLabel="Hide"
        defaultValue="secret"
      />
      <Button>Save and log in</Button>
    </Page>
  ),
};
