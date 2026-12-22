// Web NoticePage: a page opened from a link (design v4 invite 392:6360).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Avatar } from "./Avatar";
import { ButtonLink } from "./ButtonLink";
import { NoticeCard, NoticePage } from "./NoticePage";

const meta: Meta = {
  title: "Web/NoticePage",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=392-6360",
  },
};
export default meta;

export const Page: StoryObj = {
  render: () => (
    <NoticePage note="This link works once, until Dec 29. Not expecting it? Close this page.">
      <NoticeCard
        mark={<Avatar name="Bright Home" />}
        title="Join Bright Home Services"
        body="Hi Luis, you’re invited as a tech."
        wideHint="On a computer? Open this link on your phone."
      >
        <ButtonLink href="#open" size="xl">
          Open the app
        </ButtonLink>
      </NoticeCard>
      <NoticeCard
        heading="section"
        title="Don’t have the app yet?"
        steps={["Get the app.", "Come back to this page and tap Open the app."]}
      >
        <ButtonLink href="#ios" size="xl" variant="secondary">
          App Store
        </ButtonLink>
        <ButtonLink href="#android" size="xl" variant="secondary">
          Google Play
        </ButtonLink>
      </NoticeCard>
    </NoticePage>
  ),
};

export const SmallScreen: StoryObj = { ...Page, tags: ["small-screen"] };
