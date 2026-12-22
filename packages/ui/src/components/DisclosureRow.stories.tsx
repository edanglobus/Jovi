// Phone DisclosureRow: closed, and one opened by a press (design/v4/v0-release/phone-help.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useEffect } from "react";
import { DisclosureRow } from "./DisclosureRow";
import { GroupCard } from "./GroupCard";

const meta: Meta = {
  title: "Phone/DisclosureRow",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=294-635",
  },
};
export default meta;

/** Storybook draws the phone door on the web, so the second question can be pressed open. */
function Questions() {
  useEffect(() => {
    const second = document.querySelectorAll<HTMLElement>("[aria-expanded]")[1];
    if (second?.getAttribute("aria-expanded") === "false") second.click();
  }, []);
  return (
    <GroupCard>
      <DisclosureRow question="How do I invite a tech?" answer="Go to Me." />
      <DisclosureRow
        question="How is the money split worked out?"
        answer="Parts are paid back first, to whoever paid for them. The rest is split by the tech's percent."
      />
      <DisclosureRow question="Can I close a job without internet?" answer="Yes." />
    </GroupCard>
  );
}

export const OneOpen: StoryObj = { render: () => <Questions /> };
