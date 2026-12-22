// Web GroupCard: with rows, an action, a note, and empty (Figma 334:3648, design/v4/ux-review/web-today.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { ButtonLink } from "./ButtonLink";
import { GroupCard } from "./GroupCard";
import { ListRow } from "./ListRow";

const meta: Meta = {
  title: "Web/GroupCard",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=334-3648",
  },
};
export default meta;

export const Kinds: StoryObj = {
  render: () => (
    <div className="flex max-w-[560px] flex-col gap-6 bg-bg-page p-6 font-sans">
      <GroupCard title="Needs you" note="5 more">
        <ListRow
          title="Kevin Brooks · Car key"
          line="3:00 PM · no tech yet"
          tone="warning"
          end={<Button size="sm">Assign</Button>}
        />
      </GroupCard>
      <GroupCard
        title="Today's schedule"
        action={
          <ButtonLink href="#calendar" variant="tertiary" size="sm">
            Open calendar
          </ButtonLink>
        }
        note="No jobs today"
      />
      <GroupCard title="Difference" line="November 2026 vs 2025">
        <ListRow title="Revenue" amount="+12%" amountTone="good" />
        <ListRow title="Jobs" amount="−8" amountTone="bad" />
        <ListRow title="Business profit" amount="Same" />
      </GroupCard>
    </div>
  ),
};
