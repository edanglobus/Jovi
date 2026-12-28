// The web parts of the Servlex look (design/v4/servlex-look): Today with the team beside it, in Light and
// in Dark.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { type ReactNode, useState } from "react";
import { DayCard } from "./DayCard";
import { DayHours } from "./DayHours";
import { JobLine } from "./JobLine";
import { StepBar } from "./StepBar";
import { StepCell } from "./StepCell";
import { StepLine } from "./StepLine";
import { StepTitle } from "./StepTitle";
import { TeamDay } from "./TeamDay";
import { TechCell } from "./TechCell";

const meta: Meta = {
  title: "Web/Servlex look",
  parameters: {
    layout: "fullscreen",
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=523-36",
  },
};
export default meta;

const nothing = () => undefined;

const Page = ({ look = "light", children }: { look?: "light" | "dark"; children: ReactNode }) => (
  <div
    data-look={look}
    data-background="servlex"
    style={{ display: "grid", gap: 14, padding: 24, background: "var(--color-bg-surface)" }}
  >
    {children}
  </div>
);

const PARTS = [
  { id: "needs_tech", label: "Needs a tech", count: 2, color: "needsTech" },
  { id: "accepted", label: "Accepted", count: 1, color: "accepted" },
  { id: "on_the_way", label: "On the way", count: 1, color: "onTheWay" },
  { id: "arrived", label: "Arrived", count: 1, color: "arrived" },
  { id: "done", label: "Done", count: 3, color: "done" },
] as const;

const CHOICES = [
  { id: "mike", name: "Mike Reyes", line: "Free from about 12:30", mark: "Free first" },
  { id: "chris", name: "Chris Lane", line: "Free from about 1:30" },
  { id: "me", name: "Sam Carter", title: "I'll take it", line: "You're free then" },
];

function Today() {
  const [only, setOnly] = useState<string | null>(null);
  return (
    <>
      <DayCard
        progress={{ label: "3 of 8 jobs done", done: 3, all: 8 }}
        title="Chris is 25 min late"
        line="Owen Clark, 11:45 AM"
        action={{ label: "Call", spoken: "Call Chris", onPress: nothing }}
        numbers={[
          { value: "3 of 8", label: "jobs done" },
          { value: "$1,575", label: "booked today" },
          { value: "$335", label: "paid so far" },
        ]}
      />
      <div style={{ display: "grid", gridTemplateColumns: "1fr 260px", gap: 24 }}>
        <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
          <StepBar
            label="Show only one step"
            parts={PARTS.map((part) => ({
              ...part,
              spoken: `${part.label}, ${part.count}`,
              on: part.id === only,
            }))}
            onPress={(id) => setOnly((now) => (now === id ? null : id))}
          />
          <StepTitle color="needsTech">Needs a tech</StepTitle>
          <TechCell
            tech={null}
            label="Assign Nina Patel"
            assign="Assign"
            choices={CHOICES}
            onPick={nothing}
          />
          <StepTitle color="onTheWay" end="1 job">
            On the way
          </StepTitle>
          <div style={{ display: "grid", gridTemplateColumns: "140px 120px", gap: 16 }}>
            <TechCell
              tech={{ name: "Chris Lane", shownName: "Chris" }}
              label="Change the tech of Owen Clark"
              assign="Assign"
              choices={CHOICES}
              onPick={nothing}
            />
            <StepCell color="late">25 min late</StepCell>
          </div>
          <StepLine
            label="On the way since 11:08 AM. Next: Arrived"
            passed={2}
            steps={[
              { label: "Accepted", color: "accepted", time: "10:52 AM" },
              { label: "On the way", color: "onTheWay", time: "11:08 AM" },
              { label: "Arrived", color: "arrived" },
              { label: "Done", color: "done" },
            ]}
          />
        </div>
        <div style={{ display: "grid", gap: 8, alignContent: "start" }}>
          <TeamDay
            name="Mike Reyes"
            shownName="Mike"
            line="At Lucy Hale's"
            now={42}
            bars={[
              { id: "a", start: 10, width: 8, color: "done" },
              { id: "b", start: 35, width: 9, color: "arrived" },
            ]}
          />
          <TeamDay
            name="Chris Lane"
            shownName="Chris"
            line="25 min late to Owen"
            color="late"
            now={42}
            bars={[{ id: "a", start: 38, width: 9, color: "late" }]}
          />
          <TeamDay
            name="Sam Carter"
            shownName="You"
            line="Drop it to take it"
            now={42}
            bars={[]}
            isOver
          />
        </div>
      </div>
    </>
  );
}

export const OwnerToday: StoryObj = {
  render: () => (
    <Page>
      <Today />
    </Page>
  ),
};

export const OwnerTodayDark: StoryObj = {
  render: () => (
    <Page look="dark">
      <Today />
    </Page>
  ),
};

const LINE = { line: "Lockout, 18 Linden Ave", price: "$150" };
export const JobsAndHours: StoryObj = {
  render: () => (
    <Page>
      <div style={{ display: "grid", gridTemplateColumns: "640px 1fr", gap: 24 }}>
        {["640px", "340px"].map((width) => (
          <ul
            key={width}
            style={{ containerType: "inline-size", inlineSize: width, margin: 0, padding: 0 }}
          >
            <JobLine
              {...LINE}
              time="2:15 PM"
              title="Nina Patel"
              who={
                <TechCell
                  tech={null}
                  label="Assign"
                  assign="Assign"
                  choices={[]}
                  onPick={nothing}
                />
              }
              onOpen={nothing}
            />
            <JobLine
              {...LINE}
              time="11:45 AM"
              title="Harbor Dental and Medical Associates"
              mark="You"
              cell={<StepCell color="late">1 h 25 min late</StepCell>}
              onOpen={nothing}
            />
            <JobLine {...LINE} time="4:00 PM" title="Eva Lind" isMoving onOpen={nothing} />
          </ul>
        ))}
        <DayHours
          label="Your day"
          fromHour={8}
          hours={["8 AM", "9 AM", "10 AM", "11 AM"]}
          nowMinute={600}
          jobs={[
            {
              id: "a",
              title: "Alice Wong",
              startMinute: 485,
              color: "done",
              lane: { lane: 0, of: 1 },
            },
            {
              id: "b",
              title: "Tom Reed",
              startMinute: 560,
              color: "arrived",
              lane: { lane: 0, of: 2 },
            },
            {
              id: "c",
              title: "Eva Lind",
              startMinute: 570,
              color: "accepted",
              lane: { lane: 1, of: 2 },
            },
          ].map((job) => ({
            ...job,
            color: job.color as "done",
            minutes: 60,
            line: "Rekey, 9:20 AM",
            onOpen: nothing,
          }))}
        />
      </div>
    </Page>
  ),
};

export const WhoCanTakeIt: StoryObj = {
  render: () => (
    <Page>
      <div style={{ height: 260 }}>
        <TechCell
          defaultOpen
          tech={{ name: "Dana Stone", shownName: "Dana" }}
          label="Change the tech of Grace Kim"
          assign="Assign"
          choices={CHOICES}
          onPick={nothing}
        />
      </div>
    </Page>
  ),
};
