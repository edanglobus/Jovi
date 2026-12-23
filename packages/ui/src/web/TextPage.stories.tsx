// Web TextPage: a long text to read, open to anyone (B325).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { mark } from "../../testing/story-pictures";
import { Logo } from "./Logo";
import { TextLink } from "./TextLink";
import { TextPage } from "./TextPage";

const meta: Meta = { title: "Web/TextPage" };
export default meta;

export const Page: StoryObj = {
  render: () => (
    <TextPage
      logo={<Logo label="Servlex" mark={mark.uri} />}
      title="Privacy Policy"
      note="Last updated: December 23, 2026"
      foot={<TextLink href="#terms">Terms of Service</TextLink>}
    >
      <p>This page says what data we keep, why, who gets it, and how to have it deleted.</p>
      <h2>What we keep</h2>
      <ul>
        <li>
          <strong>Your account</strong>: your name, email, phone if you give it, and your password
          in a scrambled form we can’t read back.
        </li>
        <li>
          <strong>Your business</strong>: its name, phone, address and logo.
        </li>
      </ul>
      <p>We get this from you.</p>
      <h2>Contact</h2>
      <p>
        Write to us:{" "}
        <TextLink href="mailto:support@example.com">
          a.very.long.support.address.that.does.not.fit@customer-help.example.com
        </TextLink>
      </p>
    </TextPage>
  ),
};

export const SmallScreen: StoryObj = { ...Page, tags: ["small-screen"] };
