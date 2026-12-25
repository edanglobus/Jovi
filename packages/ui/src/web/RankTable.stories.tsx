// Web RankTable: job types with bars, techs with the best numbers marked, wide and narrow (Figma 375:5730).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { ChartCard } from "./ChartCard";
import { RankTable } from "./RankTable";

const best = (text: string) => ({ text, marked: true, markWords: "best" });

const tables = (
  <>
    <ChartCard topic="Job types" title="Lockout brings the most">
      <RankTable
        columns={["Job type", "You kept", "Per job"]}
        rows={[
          {
            id: "lockout",
            label: "Lockout",
            line: "34 jobs",
            href: "#lockout",
            name: "Open Lockout jobs",
            cells: [{ text: "$3,320", size: 1 }, { text: "$98" }],
          },
          {
            id: "safe",
            label: "Safe opening",
            line: "4 jobs",
            cells: [{ text: "$1,102", size: 0.33 }, best("$276")],
          },
        ]}
      />
    </ChartCard>
    <ChartCard topic="Your techs" title="Dani brought in the most">
      <RankTable
        columns={["Tech", "Jobs", "Average", "Canceled", "You kept"]}
        rows={[
          {
            id: "dani",
            label: "Dani",
            line: "$7,135 charged",
            avatar: "Dani",
            href: "#dani",
            cells: [best("32"), { text: "$223" }, { text: "3" }, best("$4,047")],
          },
          {
            id: "long",
            label: "Maximiliano Fernandez-Montgomery",
            line: "$5,505 charged",
            avatar: "Maximiliano Fernandez",
            cells: [{ text: "23" }, best("$239"), best("0"), { text: "$2,804", quiet: true }],
          },
        ]}
      />
    </ChartCard>
  </>
);

const meta: Meta = {
  title: "Web/RankTable",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=375-5730",
  },
};
export default meta;

export const WideAndNarrow: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <div className="flex w-[546px] flex-col gap-6">{tables}</div>
      <div className="flex w-[340px] flex-col gap-6">{tables}</div>
    </div>
  ),
};

const customers = (
  <ChartCard topic="Your best customers" title="Hill Country Rentals used you 9 times">
    <RankTable
      nameOnTop
      columns={["Customer", "Jobs", "Last job", "Charged"]}
      rows={[
        {
          id: "hill",
          label: "Hill Country Rentals and Property Management",
          avatar: "Hill Country",
          cells: [{ text: "9" }, { text: "September 2025", quiet: true }, { text: "$123,456" }],
        },
        {
          id: "ben",
          label: "Ben Carter",
          avatar: "Ben Carter",
          cells: [{ text: "3" }, { text: "November", quiet: true }, { text: "$610" }],
        },
      ]}
    />
  </ChartCard>
);

/** The name over three long numbers when narrow (Figma 375:7339). */
export const NameOnTop: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <div className="w-[546px]">{customers}</div>
      <div className="w-[340px]">{customers}</div>
    </div>
  ),
};
