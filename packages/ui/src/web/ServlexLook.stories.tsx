// The web parts of the Servlex look (design/v4/servlex-look): Today with the team beside it, in Light and
// in Dark.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { type ReactNode, useLayoutEffect, useState } from "react";
import { Button } from "./Button";
import type { CalendarStep } from "./CalendarBlock";
import { CalendarDay } from "./CalendarDay";
import { CalendarList } from "./CalendarList";
import { CalendarWeek } from "./CalendarWeek";
import { ChartCard } from "./ChartCard";
import { ClosedCard } from "./ClosedCard";
import { DataTable } from "./DataTable";
import { DataTableText } from "./DataTableText";
import { DayCard } from "./DayCard";
import { DayHours } from "./DayHours";
import { DayNumbers, DayTiles } from "./DayTiles";
import { Drawer } from "./Drawer";
import { DrawerHistory } from "./DrawerHistory";
import { DrawerFacts, DrawerPeople, DrawerPerson, DrawerSection } from "./DrawerParts";
import { FilterPills } from "./FilterPills";
import { GroupCard } from "./GroupCard";
import { JobLine } from "./JobLine";
import { JobListHead, JobListLine } from "./JobListLine";
import { JobRow, StepCard } from "./JobRow";
import { ListRow } from "./ListRow";
import { Menu } from "./Menu";
import { PaidMark } from "./PaidMark";
import { RankTable } from "./RankTable";
import { StatStrip } from "./StatStrip";
import { StepBar } from "./StepBar";
import { StepCell } from "./StepCell";
import { StepLine } from "./StepLine";
import { StepTitle } from "./StepTitle";
import { TeamDay } from "./TeamDay";
import { TeamDayHours } from "./TeamDayHours";
import { TechCell } from "./TechCell";
import { TextLink } from "./TextLink";
import { WeekStrip } from "./WeekStrip";

const DAY_HOURS = Array.from(
  { length: 25 },
  (_, hour) => `${hour % 12 || 12} ${hour % 24 < 12 ? "AM" : "PM"}`,
);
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
          <TeamDayHours
            label="Hours of the day"
            hours={DAY_HOURS}
            opensAt={8}
            earlier="Earlier"
            later="Later"
          >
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
          </TeamDayHours>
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

const PILLS = [
  { value: "all", label: "All" },
  { value: "todo", label: "To do" },
  { value: "done", label: "Done" },
  { value: "unpaid", label: "Not paid" },
];
const who = (name: string | null) => (
  <TechCell
    tech={name === null ? null : { name, shownName: name.split(" ")[0] as string }}
    label="Assign"
    assign="Assign"
    choices={[]}
    onPick={nothing}
  />
);
function JobList({ width }: { width: number }) {
  return (
    <div style={{ containerType: "inline-size", inlineSize: width, display: "grid", gap: 8 }}>
      <FilterPills label="Views" options={PILLS} value="all" onValueChange={nothing} />
      <JobListHead labels={["Time", "Customer", "Job", "Tech", "Step", "Price", "Money"]} />
      <StepTitle color="accepted" end="3 jobs">
        Today
      </StepTitle>
      <ul style={{ margin: 0, padding: 0 }}>
        <JobListLine
          time="11:45 AM"
          title="Owen Clark"
          line="Lockout, 61 Baltusrol Way"
          who={who("Chris Lane")}
          step={<StepCell color="late">25 min late</StepCell>}
          price="$150"
          menu={
            <Menu
              icon="more-vertical"
              label="What to do with Owen Clark"
              items={[{ label: "Open" }]}
            />
          }
          onOpen={nothing}
        />
        <JobListLine
          time="2:15 PM"
          title="Nina Patel"
          line="Lockout, 18 Linden Ave"
          who={who(null)}
          step={<StepCell color="needsTech">Needs a tech</StepCell>}
          price="$150"
          isOpen
          onOpen={nothing}
        />
        <JobListLine
          time="9:30 AM"
          title="Harbor Dental and Medical Associates"
          line="Lockout, 20 Main St"
          who={who("Dana Stone")}
          step={<StepCell color="done">Done</StepCell>}
          price="$1,300.50"
          paid={<PaidMark color="accepted">Invoice sent</PaidMark>}
          onOpen={nothing}
        />
      </ul>
    </div>
  );
}
/** The list of every job, beside an open job, and on a phone. */
export const EveryJob: StoryObj = {
  render: () => (
    <Page>
      <JobList width={980} />
      <div style={{ display: "flex", alignItems: "start", gap: 40, marginBlockStart: 32 }}>
        <JobList width={580} />
        <JobList width={350} />
      </div>
    </Page>
  ),
};

const DAYS = [
  ["Today", "2 need a tech", "needs"],
  ["Tue", "3 jobs", "busy"],
  ["Wed", "1 job", "busy"],
  ["Thu", "Free", "free"],
  ["Fri", "Free", "free"],
  ["Sat", "Free", "free"],
  ["Sun", "Free", "free"],
].map(([weekday = "", words, tone], index) => ({
  id: `${index}`,
  weekday,
  date: `${index + 22}`,
  words,
  tone: tone as "needs" | "busy" | "free",
}));

const BLOCKS: [string, number, number, string, CalendarStep, string][] = [
  [
    "none",
    14 * 60,
    60,
    "Nina Patel",
    { color: "needsTech", words: "Needs a tech", isOver: false },
    "2:00 PM",
  ],
  [
    "none",
    15 * 60 + 15,
    30,
    "Eva Lind",
    { color: "waiting", words: "Waiting", isOver: false },
    "3:15 PM",
  ],
  [
    "mike",
    11 * 60,
    60,
    "Lucy Hale",
    { color: "arrived", words: "Arrived", isOver: false },
    "11:00 AM",
  ],
  [
    "mike",
    13 * 60,
    120,
    "Harbor Dental and Medical Associates",
    { color: "accepted", words: "Accepted", isOver: false },
    "1:00 PM",
  ],
  [
    "me",
    11 * 60 + 30,
    60,
    "Owen Clark",
    { color: "late", words: "25 min late", isOver: false },
    "11:30 AM",
  ],
  [
    "me",
    13 * 60,
    60,
    "Tom Reed",
    { color: "done", words: "Done, 2:00 PM", isOver: true },
    "1:00 PM",
  ],
  [
    "me",
    14 * 60 + 15,
    60,
    "Ann Bo",
    { color: "waiting", words: "Canceled", isOver: true },
    "2:15 PM",
  ],
];
const TECHS = [
  { id: "none", name: "No tech", line: "2 jobs", isPerson: false },
  { id: "mike", name: "Mike Reyes", line: "2 jobs, busy until 12:00", isPerson: true },
  { id: "me", name: "You", fullName: "Sam Carter", line: "3 jobs", isPerson: true },
];

function Calendar({ look }: { look: "light" | "dark" }) {
  const [day, setDay] = useState("0");
  const of = (id: string) =>
    BLOCKS.filter(([tech]) => tech === id).map(([, startMinute, minutes, title, step, time]) => ({
      id: title,
      startMinute,
      minutes,
      title,
      line: `${time}, Lockout, 18 Linden Ave`,
      time,
      step,
      status: { words: step.words, tone: "neutral" as const },
      look: "taken" as const,
      lane: { lane: 0, of: 1 },
      onOpen: nothing,
    }));
  const jobs = TECHS.flatMap(({ id }) => of(id).slice(0, 1));
  return (
    <Page look={look}>
      <WeekStrip label="December 22 to 28" days={DAYS} value={day} onValueChange={setDay} />
      <CalendarDay
        isPlain
        label="Tuesday, December 22"
        fromHour={11}
        opensAt={11}
        hours={["11 AM", "12 PM", "1 PM", "2 PM", "3 PM", "4 PM", "5 PM"]}
        columns={TECHS.map((tech) => ({ ...tech, blocks: of(tech.id) }))}
      />
      <CalendarWeek
        isPlain
        isFull
        groupWords={{
          done: (count) => `${count} done`,
          jobs: (count) => `${count} jobs`,
          more: (count) => `${count} more`,
        }}
        label="December 22 to 28"
        days={DAYS.map(({ words: _, tone: _tone, ...one }, index) => ({
          ...one,
          isToday: index === 0,
          onOpen: nothing,
        }))}
        rows={TECHS.map((tech) => ({
          ...tech,
          days: DAYS.map((_, index) => (index === 0 ? of(tech.id) : [])),
        }))}
      />
      <div style={{ inlineSize: 350 }}>
        <CalendarList label="Today" days={[{ id: "0", started: [], ahead: jobs }]} />
      </div>
    </Page>
  );
}
/** The seven days, a day by tech, the Week, and the list of a phone's window. */
export const TeamCalendar: StoryObj = { render: () => <Calendar look="light" /> };
export const TeamCalendarDark: StoryObj = { render: () => <Calendar look="dark" /> };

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
          day="2026-12-28"
          label="Your day"
          fromHour={8}
          opensAt={8}
          hours={["8 AM", "9 AM", "10 AM", "11 AM"]}
          nowMinute={600}
          spots={[
            { startMinute: 620, minutes: 40, words: "Add a job at 10:20 AM", onPress: nothing },
          ]}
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

/** A job in the side panel (B905): tabs, gray cards, a total, and what happened. */
function OneJobPanel({ startsOn, look }: { startsOn: string; look: "light" | "dark" }) {
  // A panel is drawn on the body, outside `Page`, so the whole document gets the look, as in the app.
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    Object.assign(dataset, { look, background: "servlex" });
    return () => {
      delete dataset.look;
      delete dataset.background;
    };
  }, [look]);
  const [tab, setTab] = useState(startsOn);
  const change = <TextLink onClick={nothing}>Change</TextLink>;
  return (
    <Drawer
      open
      modal={false}
      isGrouped
      title="Grace Kim"
      facts="Lock change, 1:00 PM"
      closeLabel="Close"
      main={{ label: "Call Dana", href: "tel:+12025550147", icon: "phone" }}
      actions={[{ label: "Edit job", onSelect: nothing }]}
      tabs={{
        label: "What to show",
        value: tab,
        onValueChange: setTab,
        items: [
          {
            value: "job",
            label: "Job",
            content: (
              <>
                <DrawerSection title="Who can take it" aside="At 1:00 PM">
                  <DrawerPeople>
                    <DrawerPerson name="Mike Reyes" line="Free first, 1 job today" />
                    <DrawerPerson name="I'll take it" avatarName="Sam Carter" line="Free" />
                  </DrawerPeople>
                </DrawerSection>
                <DrawerSection title="Details">
                  <DrawerFacts
                    items={[
                      { label: "Job", value: "Lock change #1004" },
                      { label: "Tech", value: "Dana Stone", end: change },
                    ]}
                  />
                </DrawerSection>
              </>
            ),
          },
          {
            value: "money",
            label: "Money",
            content: (
              <>
                <DrawerSection isBare>
                  <ClosedCard title="$160.00" line="came in. The job is closed." />
                </DrawerSection>
                <DrawerSection>
                  <DrawerFacts
                    items={[
                      { label: "Price told", value: "$320.00" },
                      { label: "Dana keeps 35%", value: "-$112.00", end: change },
                      { label: "Your share would be", value: "$208.00", isTotal: true },
                    ]}
                  />
                </DrawerSection>
                <DrawerSection>
                  <DrawerHistory
                    events={[
                      { key: "b", title: "Dana said yes", time: "9:30 AM", color: "accepted" },
                      { key: "a", title: "Sam added the job", time: "8:45 AM", color: "needsTech" },
                    ]}
                  />
                </DrawerSection>
              </>
            ),
          },
        ],
      }}
    />
  );
}

export const OneJob: StoryObj = {
  render: () => (
    <Page>
      <OneJobPanel startsOn="job" look="light" />
    </Page>
  ),
};

export const OneJobMoneyDark: StoryObj = {
  render: () => (
    <Page look="dark">
      <OneJobPanel startsOn="money" look="dark" />
    </Page>
  ),
};

type PastRow = { id: string; day: string; who: string; sum: string };
const PAST: PastRow[] = [
  { id: "a", day: "Dec 19, 2026", who: "Mike Reyes paid you", sum: "$604.50" },
  { id: "b", day: "Dec 12, 2026", who: "You paid Dana Stone", sum: "$241.50" },
];

/** The cards and tables of every other page (B913): gray groups, and lines on the page. */
const Cards = () => (
  <>
    <StatStrip
      divided
      items={[
        { label: "Charged", value: "$19,065", line: "$16,260 by Nov 22" },
        { label: "Jobs done", value: "87", line: "78 by Nov 22" },
      ]}
    />
    <GroupCard title="You owe" titleStep="needsTech" total="$281.00">
      <ListRow avatar="Chris Lane" title="Chris Lane" line="2 jobs" amount="$176.00" />
      <ListRow avatar="Dana Stone" title="Dana Stone" line="1 job" amount="$105.00" />
    </GroupCard>
    <ChartCard topic="Your techs" title="Mike brought in the most" note="Open a tech to see more.">
      <RankTable
        columns={["Tech", "Jobs", "You kept"]}
        rows={[
          {
            id: "mike",
            label: "Mike Reyes",
            cells: [{ text: "32", marked: true, markWords: "best" }, { text: "$4,047" }],
          },
          { id: "chris", label: "Chris Lane", cells: [{ text: "23" }, { text: "$2,805" }] },
        ]}
      />
    </ChartCard>
    <DataTable<PastRow>
      label="Past settle-ups"
      columns={[
        { id: "day", header: "Day", cell: (row) => <DataTableText top={row.day} muted /> },
        { id: "who", header: "Who", cell: (row) => <DataTableText top={row.who} /> },
        { id: "sum", header: "Amount", align: "end", cell: (row) => row.sum },
        {
          id: "status",
          header: "Status",
          width: 144,
          cell: () => <PaidMark color="done">Settled</PaidMark>,
        },
      ]}
      groups={[{ id: "past", title: "Past settle-ups", titleStep: "done", rows: PAST }]}
      rowId={(row) => row.id}
    />
  </>
);

export const CardsAndTables: StoryObj = {
  render: () => (
    <Page>
      <Cards />
    </Page>
  ),
};

export const CardsAndTablesDark: StoryObj = {
  render: () => (
    <Page look="dark">
      <Cards />
    </Page>
  ),
};

const TILES = [
  { id: "needsTech", label: "Needs a tech", count: 2, icon: "user", color: "needsTech" },
  { id: "underWay", label: "Under way", count: 2, icon: "directions", color: "onTheWay" },
  { id: "comingUp", label: "Coming up", count: 1, icon: "calendar", color: "accepted" },
  { id: "done", label: "Done", count: 3, icon: "check", color: "done" },
] as const;

/** Today in a phone's browser (19-compare-phone-and-browser.webp, B951). */
const PhoneDay = ({ look = "light" }: { look?: "light" | "dark" }) => (
  <div
    data-look={look}
    data-background="servlex"
    style={{
      display: "grid",
      gap: 8,
      inlineSize: 390,
      boxSizing: "border-box",
      padding: 16,
      background: "var(--color-bg-page)",
    }}
  >
    <DayTiles
      label="Show only"
      tiles={TILES.map((tile) => ({ ...tile, spoken: `${tile.label}, ${tile.count} jobs` }))}
      onPress={nothing}
    />
    <DayNumbers
      items={[
        { label: "Booked", value: "$1,575" },
        { label: "Paid so far", value: "$335" },
        { label: "Left for you", value: "$977", isTheirs: true },
      ]}
    />
    <StepCard title="Needs a tech" color="needsTech">
      <JobRow
        title="Nina Patel"
        line="2:15 PM, Lockout"
        onOpen={nothing}
        action={
          <Button variant="soft" size="sm">
            Assign
          </Button>
        }
      />
    </StepCard>
    <StepCard
      title="Accepted"
      color="accepted"
      end="5 jobs"
      more={{ label: "Show 2 more", onPress: nothing }}
    >
      <JobRow
        title="Harbor Dental and Medical Associates"
        mark="You"
        line="Lock change, 9 Meisel Ave, Springfield"
        end={{ top: "1:00 PM", under: "Accepted", underColor: "accepted" }}
        onOpen={nothing}
      />
      <JobRow
        title="Owen Clark"
        line="Lockout, 61 Baltusrol Way"
        end={{ top: "11:45 AM", under: "Chris, 25 min late", underColor: "late" }}
        onOpen={nothing}
      />
    </StepCard>
  </div>
);

export const PhoneToday: StoryObj = { render: () => <PhoneDay /> };
export const PhoneTodayDark: StoryObj = { render: () => <PhoneDay look="dark" /> };
