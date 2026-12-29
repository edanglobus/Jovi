// The phone parts of the Servlex look (design/v4/servlex-look): Today and a job's page, as pages would use
// them, in Light and in Dark.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { type ReactNode, useEffect, useState } from "react";
import { Appearance, Text, View } from "react-native";
import { NewGroups } from "../group-look";
import { showLook, useColors } from "../look";
import { ActionTiles } from "./ActionTiles";
import { AnswerTiles } from "./AnswerTiles";
import { BluePage } from "./BluePage";
import { BottomSheet } from "./BottomSheet";
import { Button } from "./Button";
import { DayCard } from "./DayCard";
import { DayNumbers } from "./DayNumbers";
import { FactRows } from "./FactRows";
import { GroupCard } from "./GroupCard";
import { HistoryLine } from "./HistoryLine";
import { InfoRow } from "./InfoRow";
import { JobRow } from "./JobRow";
import { ListRow } from "./ListRow";
import { OfferRail, type RailCard } from "./OfferRail";
import { PageFooter } from "./PageFooter";
import { Segmented } from "./Segmented";
import { StepGroup } from "./StepGroup";
import { StepLine } from "./StepLine";
import { StepTiles } from "./StepTiles";
import { SwipeHint } from "./SwipeHint";

const meta: Meta = {
  title: "Phone/Servlex look",
  parameters: {
    layout: "fullscreen",
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=523-36",
  },
};
export default meta;

// react-native-web follows the browser and has no such call.
Appearance.setColorScheme ??= () => undefined;

const nothing = () => undefined;

function Page({ look = "light", children }: { look?: "light" | "dark"; children: ReactNode }) {
  useEffect(() => {
    showLook({ look, background: "servlex" });
    return () => showLook({ look: "light", background: "clean" });
  }, [look]);
  const { bg } = useColors();
  return (
    <View style={{ minHeight: "100vh" as never, gap: 10, padding: 16, backgroundColor: bg.page }}>
      {children}
    </View>
  );
}

function Today() {
  const [only, setOnly] = useState<string | null>(null);
  const tile = (id: string) => ({
    id,
    on: only === id,
  });
  return (
    <>
      <DayCard
        progress={{ label: "3 of 8 jobs done", done: 3, all: 8 }}
        title="2 jobs need a tech"
        line="The first is at 2:15 PM"
        action={{ label: "Assign", spoken: "Assign Nina Patel", onPress: nothing }}
      />
      <StepTiles
        label="Show only"
        onPress={(id) => setOnly((now) => (now === id ? null : id))}
        tiles={[
          {
            ...tile("needs"),
            label: "Needs a tech",
            count: 2,
            spoken: "Needs a tech, 2 jobs",
            icon: "user",
            color: "needsTech",
          },
          {
            ...tile("way"),
            label: "Under way",
            count: 2,
            spoken: "Under way, 2 jobs",
            icon: "directions",
            color: "onTheWay",
          },
          {
            ...tile("next"),
            label: "Coming up",
            count: 1,
            spoken: "Coming up, 1 job",
            icon: "calendar",
            color: "accepted",
          },
          {
            ...tile("done"),
            label: "Done",
            count: 3,
            spoken: "Done, 3 jobs",
            icon: "check",
            color: "done",
          },
        ]}
      />
      <DayNumbers
        items={[
          { label: "Booked", value: "$1,575" },
          { label: "Paid so far", value: "$335" },
          { label: "Left for you", value: "$977", isTheirs: true },
        ]}
      />
      <View style={{ height: 8 }} />
      <StepGroup title="Needs a tech" color="needsTech">
        <JobRow
          title="Nina Patel"
          line="2:15 PM, lockout"
          onPress={nothing}
          action={{ label: "Assign", spoken: "Assign Nina Patel", onPress: nothing }}
        />
        <JobRow
          title="Meadowbrook Property Management"
          line="4:00 PM, rekey"
          onPress={nothing}
          action={{ label: "Assign", spoken: "Assign Meadowbrook", onPress: nothing }}
        />
      </StepGroup>
      <StepGroup title="On the way" color="onTheWay">
        <JobRow
          title="Owen Clark"
          line="Lockout, 212 Hillside Ave"
          end={{ top: "11:45 AM", under: "Chris, 25 min late", underColor: "late" }}
          onPress={nothing}
          swipe={[
            { id: "customer", label: "Call customer", icon: "phone", onPress: nothing },
            { id: "tech", label: "Call tech", icon: "phone", onPress: nothing },
            { id: "change", label: "Change tech", icon: "users", onPress: nothing },
          ]}
        />
      </StepGroup>
      <StepGroup
        title="Done"
        color="done"
        end="$635.00"
        more={{ label: "Show 2 more", onPress: nothing }}
      >
        <JobRow
          title="Harbor Dental and Medical Associates"
          line="Lockout, 20 Main St"
          end={{ top: "$300", under: "Dana" }}
          onPress={nothing}
        />
      </StepGroup>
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

/** The owner's own jobs first, a sign on them elsewhere, and the hint (pictures 23 and 24). */
function MyJobs() {
  return (
    <>
      <StepGroup title="My jobs" end="2 left">
        <JobRow
          title="Grace Kim"
          line="1:00 PM, 9 Meisel Ave"
          onPress={nothing}
          action={{ label: "On my way", spoken: "On my way to Grace Kim", onPress: nothing }}
        />
        <JobRow
          title="Nina Patel"
          line="Lockout, 18 Linden Ave"
          end={{ top: "2:15 PM", under: "Accepted", underColor: "accepted" }}
          onPress={nothing}
        />
      </StepGroup>
      <SwipeHint
        words="Swipe a job to call or change it"
        done={{ label: "Got it", onPress: nothing }}
      />
      <StepGroup title="Done" color="done">
        <JobRow
          title="Alice Wong"
          mark="You"
          line="Lockout, 7 Tooker Ave"
          end={{ top: "$150" }}
          onPress={nothing}
        />
        <JobRow
          title="Harbor Dental and Medical Associates"
          mark="You"
          line="Lockout, 20 Main St"
          end={{ top: "$300" }}
          onPress={nothing}
        />
      </StepGroup>
    </>
  );
}

export const OwnerJobs: StoryObj = {
  render: () => (
    <Page>
      <MyJobs />
    </Page>
  ),
};

export const OwnerJobsDark: StoryObj = {
  render: () => (
    <Page look="dark">
      <MyJobs />
    </Page>
  ),
};

const press = (label: string) => ({ label, spoken: label, onPress: nothing });
const offer = (id: string, more: Partial<RailCard>): RailCard => ({
  id,
  title: "2:15 PM, lockout",
  line: "1.2 miles, Springfield",
  amount: { value: "$52.50", under: "of $150" },
  no: press("I can't"),
  yes: { ...press("Take it"), working: null },
  ...more,
});
const taken = { word: "Taken", line: "Someone else said yes first." };
const RAILS: RailCard[][] = [
  [offer("a", {}), offer("b", { title: "2:45 PM, lock change" }), offer("c", {})],
  [
    offer("a", {
      title: "2:45 PM, lock change",
      line: "3.4 miles, North Plainfield Township",
      amount: { value: "35%", under: "no price yet" },
      note: { text: "Usually $77 to $112 for you", isWarning: false },
    }),
  ],
  [
    offer("a", {
      note: { text: "You have another job at 2:15 PM", isWarning: true },
      yes: { ...press("Take both"), working: null },
    }),
    offer("b", { taken: { ...taken, ok: press("OK") } }),
  ],
  [offer("a", { taken: { ...taken, goesIn: 3000, isHeld: true } }), offer("b", {})],
  [offer("a", { problem: "No answer. Try again.", yes: { ...press("Take it"), working: null } })],
];

function Offers() {
  return RAILS.map((cards, index) => (
    <OfferRail
      // biome-ignore lint/suspicious/noArrayIndexKey: the list never changes.
      key={index}
      title={cards.length > 1 ? "Can you take these?" : "Can you take this?"}
      place={(number, count) => `${number} of ${count}`}
      cards={cards}
    />
  ));
}

export const JobOffers: StoryObj = {
  render: () => (
    <Page>
      <Offers />
    </Page>
  ),
};

export const JobOffersDark: StoryObj = {
  render: () => (
    <Page look="dark">
      <Offers />
    </Page>
  ),
};

export const Logo: StoryObj = {
  render: () => (
    <Page>
      {[0, 1, 4, 8].map((done) => (
        <DayCard
          key={done}
          progress={{ label: `${done} of 8 jobs done`, done, all: 8 }}
          title={done === 8 ? "All 8 jobs are done" : "Good morning, Sam"}
          line={`${done} of 8 done`}
        />
      ))}
    </Page>
  ),
};

const STEPS = [
  { label: "Accepted", color: "accepted", time: "10:52 AM" },
  { label: "On the way", color: "onTheWay", time: "11:08 AM" },
  { label: "Arrived", color: "arrived", time: "11:28 AM" },
  { label: "Done", color: "done", time: "12:04 PM" },
] as const;

export const JobPage: StoryObj = {
  render: () => (
    <Page>
      <Text style={{ fontSize: 34, fontWeight: "700" }}>14 Park Row</Text>
      <ActionTiles
        actions={[
          { label: "Directions", icon: "directions", onPress: nothing },
          { label: "Call", icon: "phone", onPress: nothing },
          { label: "Message", icon: "message", onPress: nothing },
          { label: "Photos", icon: "camera", onPress: nothing },
        ]}
      />
      {[0, 1, 2, 3, 4].map((passed) => (
        <StepLine key={passed} label={`${passed} of 4 steps`} steps={STEPS} passed={passed} />
      ))}
    </Page>
  ),
};

const FACTS = [
  { key: "job", label: "Job", value: "Rekey #5101" },
  {
    key: "tech",
    label: "Tech",
    value: "Dana Fox",
    action: { label: "Change", spoken: "Change the tech", onPress: nothing },
  },
  { key: "address", label: "Address", value: "1200 Barton Springs Rd, Austin, TX 78704" },
  { key: "yours", label: "Your share would be", value: "$96.20", isTotal: true },
];

const EVENTS = [
  { key: "4", title: "Dana arrived", time: "11:28 AM", color: "arrived" },
  { key: "3", title: "Dana is on the way", time: "11:08 AM", color: "onTheWay" },
  { key: "2", title: "Sam gave it to Dana", time: "10:52 AM", color: "accepted" },
  { key: "1", title: "Sam added the job", time: "Dec 27, 6:40 PM", color: "needsTech" },
] as const;

function JobParts() {
  const [tab, setTab] = useState("job");
  return (
    <NewGroups>
      <Segmented
        isRound
        label="What to show"
        options={[
          { value: "job", label: "Job" },
          { value: "money", label: "Money" },
          { value: "parts", label: "Parts, photos" },
          { value: "history", label: "History" },
        ]}
        value={tab}
        onValueChange={setTab}
      />
      <GroupCard title="Who can take it" titleStep="needsTech">
        <ListRow avatar="Dana Fox" title="Dana Fox" line="Free first · Free at 2:15" tone="good" />
        <ListRow
          avatar="Chris Romero"
          title="Chris Romero"
          line="Busy 2:00 to 3:00 PM"
          tone="warning"
        />
      </GroupCard>
      <FactRows rows={FACTS} />
      <GroupCard title="Before you go in">
        <InfoRow label="Note for the tech" value="Gate code 4410. The dog is friendly." />
      </GroupCard>
      <HistoryLine events={EVENTS} />
      <PageFooter isFloating bottomInset={0}>
        <Button>Close the job</Button>
      </PageFooter>
    </NewGroups>
  );
}

export const JobPageParts: StoryObj = {
  render: () => (
    <Page>
      <JobParts />
    </Page>
  ),
};

export const JobPagePartsDark: StoryObj = {
  render: () => (
    <Page look="dark">
      <JobParts />
    </Page>
  ),
};

const HOW = ["Cash", "Card", "Zelle", "Other"].map((label) => ({ id: label, label }));
const NO_BARS = { top: 0, bottom: 0 };

function JobCloses() {
  return (
    <>
      <View className="h-[430px]">
        <BottomSheet
          title="How did Lucy pay $160?"
          line="You keep $56.00"
          close={{ label: "Cancel", onPress: nothing }}
          insets={NO_BARS}
        >
          <AnswerTiles label="How they paid" answers={HOW} onAnswer={nothing} />
          <GroupCard>
            <ListRow title="Parts used" line="None" />
          </GroupCard>
        </BottomSheet>
      </View>
      <View className="h-[430px]">
        <BluePage
          title="$56.00"
          line="is yours. The job is closed."
          notes={["You give the business $104.00."]}
          action={{ label: "Next job", onPress: nothing }}
          insets={NO_BARS}
        />
      </View>
    </>
  );
}

export const JobClose: StoryObj = {
  render: () => (
    <Page>
      <JobCloses />
    </Page>
  ),
};

export const JobCloseDark: StoryObj = {
  render: () => (
    <Page look="dark">
      <JobCloses />
    </Page>
  ),
};
