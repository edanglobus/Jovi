// The phone parts of the Servlex look (design/v4/servlex-look): Today and a job's page, as pages would use
// them, in Light and in Dark.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { type ReactNode, useEffect, useState } from "react";
import { Appearance, Text, View } from "react-native";
import { showLook, useColors } from "../look";
import { ActionTiles } from "./ActionTiles";
import { DayCard } from "./DayCard";
import { DayNumbers } from "./DayNumbers";
import { JobRow } from "./JobRow";
import { StepGroup } from "./StepGroup";
import { StepLine } from "./StepLine";
import { StepTiles } from "./StepTiles";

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
