// Web CalendarDay: the design's day (Figma 405:6555), and blocks taller than their time.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import type { CalendarBlock } from "./CalendarBlock";
import { CalendarDay } from "./CalendarDay";

const nothing = () => undefined;
const FULL = { lane: 0, of: 1 };

const block = (id: string, parts: Partial<CalendarBlock>): CalendarBlock => ({
  id,
  startMinute: 540,
  minutes: 90,
  title: "Omar Haddad",
  line: "Rekey, 2 locks, 5 Hill Dr",
  status: { words: "Accepted, 5:15 PM", tone: "neutral" },
  look: "taken",
  onOpen: nothing,
  ...parts,
});
const move = { name: "Move Omar Haddad to another tech", onSelect: nothing };
const assign = { label: "Assign tech", name: "Assign tech to Kevin Brooks", onSelect: nothing };
const done = { status: { words: "Done", tone: "success" }, look: "closed" } as const;

const kevin = block("kevin", {
  startMinute: 900,
  title: "Kevin Brooks",
  line: "Car key, 88 Elm St",
  status: { words: "In 50 min", tone: "warning" },
  look: "open",
  button: assign,
});
const linda = block("linda", {
  startMinute: 810,
  minutes: 165,
  title: "Linda Park",
  line: "Smart lock install, 410 Lake Ave",
  status: { words: "On the way", tone: "info", hollow: true },
  look: "active",
  late: "40 min late, was 1:30 PM",
  button: { label: "Call Carlos", name: "Call Carlos about Linda Park", href: "tel:+13125550142" },
  move,
});

const meta: Meta = {
  title: "Web/CalendarDay",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=405-6555",
  },
};
export default meta;

const Day: StoryObj = {
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <CalendarDay
        label="Tuesday, December 22"
        fromHour={8}
        opensAt={8}
        hours={["8 AM", "9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM", "3 PM", "4 PM", "5 PM"]}
        now={{ minute: 850, label: "2:10 PM" }}
        columns={[
          {
            id: "none",
            name: "Needs a tech",
            line: "1 job",
            isPerson: false,
            blocks: [{ ...kevin, lane: FULL }],
          },
          {
            id: "dani",
            name: "Dani Reyes",
            line: "2 jobs, free until 5:15",
            isPerson: true,
            // Seen only under the pointer.
            slots: [870, 900, 930, 960, 990].map((startMinute) => ({
              startMinute,
              minutes: 30,
              onPick: nothing,
            })),
            blocks: [
              {
                ...block("sarah", {
                  startMinute: 630,
                  minutes: 60,
                  title: "Sarah Miller",
                  line: "Lockout, 12 Oak St",
                  ...done,
                }),
                lane: FULL,
              },
              { ...block("omar", { startMinute: 1035, move }), lane: FULL },
            ],
            preview: {
              startMinute: 900,
              minutes: 90,
              title: "Car key",
              line: "Dani · 3:00 PM · preview",
            },
          },
          {
            id: "carlos",
            name: "Carlos Mendez",
            line: "1 job, busy until 4:15",
            isPerson: true,
            blocks: [{ ...linda, lane: FULL }],
          },
        ]}
      />
    </div>
  ),
};

export const DesignDay: StoryObj = Day;
export const DesignDaySmallScreen: StoryObj = { ...Day, tags: ["small-screen"] };

/** Short jobs: side by side, and each as tall as its words. */
export const ShortJobs: StoryObj = {
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <CalendarDay
        label="Wednesday, December 23"
        fromHour={9}
        opensAt={9}
        hours={["9 AM", "10 AM", "11 AM", "12 PM", "1 PM"]}
        columns={[
          {
            id: "none",
            name: "Needs a tech",
            line: "2 jobs",
            isPerson: false,
            blocks: [
              {
                ...kevin,
                id: "urgent",
                startMinute: 540,
                note: "Urgent · Offered to 2 techs",
                lane: FULL,
              },
              { ...kevin, id: "short", startMinute: 690, minutes: 30, lane: FULL },
            ],
          },
          {
            id: "dani",
            name: "Dani Reyes",
            line: "3 jobs",
            isPerson: true,
            blocks: [
              {
                ...block("one", {
                  minutes: 15,
                  status: { words: "Accepted", tone: "neutral" },
                }),
                move,
                lane: { lane: 0, of: 2 },
              },
              {
                ...block("two", { startMinute: 555, minutes: 15, title: "Tom Becker", ...done }),
                lane: { lane: 1, of: 2 },
              },
              { ...linda, id: "late", startMinute: 660, minutes: 30, lane: FULL },
            ],
          },
        ]}
      />
    </div>
  ),
};

/** Two late jobs of one tech at one time: a long name is cut and its button stays in its block. */
export const TwoLateJobs: StoryObj = {
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <CalendarDay
        label="Tuesday, December 22"
        fromHour={13}
        opensAt={13}
        hours={["1 PM", "2 PM", "3 PM", "4 PM"]}
        columns={[
          {
            id: "alexandria",
            name: "Alexandria Montgomery-Fitzgerald",
            line: "2 jobs, busy now",
            isPerson: true,
            blocks: ["linda", "sarah"].map((id, lane) => ({
              ...linda,
              id,
              button: {
                label: "Call Alexandria",
                name: `Call Alexandria about ${id}`,
                href: "tel:+13125550142",
              },
              lane: { lane, of: 2 },
            })),
          },
        ]}
      />
    </div>
  ),
};
