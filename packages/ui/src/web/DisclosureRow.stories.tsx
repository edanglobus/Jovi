// Web DisclosureRow: closed and open, wide and narrow (design/v4/v0-release/web-help.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useEffect, useRef } from "react";
import { DisclosureRow } from "./DisclosureRow";
import { GroupCard } from "./GroupCard";

const meta: Meta = {
  title: "Web/DisclosureRow",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=308-2541",
  },
};
export default meta;

/** The second one of the box is pressed open. */
function useOpened() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const second = box.current?.querySelectorAll<HTMLElement>("[aria-expanded]")[1];
    if (second?.getAttribute("aria-expanded") === "false") second.click();
  }, []);
  return box;
}

/** The second question is pressed open. */
function Questions() {
  const box = useOpened();
  return (
    <div ref={box}>
      <GroupCard title="Common questions">
        <DisclosureRow question="How do I invite a tech?" answer="Go to Team." />
        <DisclosureRow
          question="How is the money split worked out?"
          answer="Parts are paid back first, to whoever paid for them. The rest is split by the tech's percent."
        />
        <DisclosureRow question="How do I settle up with a tech?" answer="Go to Money." />
      </GroupCard>
    </div>
  );
}

export const WideAndNarrow: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <Questions />
      <div className="w-[342px]">
        <Questions />
      </div>
    </div>
  ),
};
