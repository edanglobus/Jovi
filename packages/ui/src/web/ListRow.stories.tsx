// Web ListRow: a waiting job, a person, the schedule, wide and narrow (Figma 334:3648, design/v4/ux-review/web-today.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { ButtonLink } from "./ButtonLink";
import { GroupCard } from "./GroupCard";
import { ListRow } from "./ListRow";

const rows = (
  <GroupCard title="Rows">
    <ListRow
      title="Kevin Brooks · Car key"
      line="3:00 PM · no tech yet"
      tone="warning"
      end={<Button size="sm">Assign</Button>}
    />
    <ListRow
      avatar="Dana Rosen"
      title="Dana Rosen"
      line="At Sarah Miller, Lockout"
      end={
        <ButtonLink href="tel:+15551112222" variant="tertiary" size="sm">
          Call
        </ButtonLink>
      }
    />
    <ListRow
      time="9:00 AM"
      bar="success"
      title="James Carter"
      line="Rekey · Mike"
      end={<Badge tone="success">Done</Badge>}
      amount="$240.00"
    />
    <ListRow
      time="10:30 AM"
      bar="info"
      title="Sarah Miller"
      line="Lockout · Dani"
      onOpen={() => undefined}
      end={
        <>
          <Badge tone="info">In progress</Badge>
          <Button variant="secondary" size="sm">
            Close job
          </Button>
        </>
      }
      amount="$185.00"
    />
    <ListRow
      time="1:30 PM"
      bar="neutral"
      title="Linda Park"
      line="Smart lock install · Carlos"
      end={<Badge tone="neutral">Scheduled</Badge>}
      amount={null}
    />
  </GroupCard>
);

const meta: Meta = {
  title: "Web/ListRow",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=334-3648",
  },
};
export default meta;

export const WideAndNarrow: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      {rows}
      <div className="w-[342px]">{rows}</div>
    </div>
  ),
};
