// Web PersonList: customers to call, and names alone, wide and narrow (Figma 375:7339).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ButtonLink } from "./ButtonLink";
import { ChartCard } from "./ChartCard";
import { PersonList } from "./PersonList";

const people = [
  { id: "1", name: "Oak Hill Realty", line: "4 jobs, last in August" },
  { id: "2", name: "Nina Alvarez", line: "2 jobs, last in July" },
  { id: "3", name: "The Lakeside Family Dental Practice", line: "3 jobs, last in August 2025" },
];
const withCall = people.map((person) => ({
  ...person,
  end: (
    <ButtonLink href="tel:+15125550001" variant="secondary" size="sm" icon="phone">
      Call
    </ButtonLink>
  ),
}));

const meta: Meta = {
  title: "Web/PersonList",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=375-7339",
  },
};
export default meta;

export const WideAndNarrow: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <ChartCard topic="To call again" title="3 good customers went quiet">
        <PersonList rows={withCall} />
      </ChartCard>
      <div className="flex w-[320px] flex-col gap-6">
        <ChartCard topic="To call again" title="3 good customers went quiet">
          <PersonList rows={withCall} />
        </ChartCard>
        <ChartCard topic="Customers who come back" title="20 of 87 jobs came from past customers">
          <PersonList rows={people} />
        </ChartCard>
      </div>
    </div>
  ),
};
