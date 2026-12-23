// Web StepPage: one step of a setup (design v4 onboarding, web-setup-2-business).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { Input } from "./Input";
import { PreviewPanel } from "./PreviewPanel";
import { StepPage } from "./StepPage";
import { TextLink } from "./TextLink";

const meta: Meta = { title: "Web/StepPage", parameters: { layout: "fullscreen" } };
export default meta;

export const Step: StoryObj = {
  render: () => (
    <StepPage
      logo={<span className="text-title">Servlex</span>}
      step={2}
      stepCount={4}
      stepLabel="Step 2 of 4"
      title="What is your business called?"
      subtitle="Customers see this on receipts and emails."
      corner={<TextLink>Finish later</TextLink>}
      actions={
        <>
          <TextLink icon="chevron-back">Back</TextLink>
          <Button size="xl">Continue</Button>
        </>
      }
      aside={<PreviewPanel title="This is what your customer gets.">{null}</PreviewPanel>}
    >
      <Input size="lg" label="Business name" />
    </StepPage>
  ),
};
