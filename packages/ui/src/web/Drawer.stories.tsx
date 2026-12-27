// Web Drawer: a job at the inline end, open, and closed behind its button (keys.spec.ts). The job
// panels follow design/v4/side-panel (web-job, web-job-done, phone-size-job, web-new-job).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { Badge } from "./Badge";
import { Button } from "./Button";
import { ButtonLink } from "./ButtonLink";
import { Checkbox } from "./Checkbox";
import { ChoiceChips } from "./ChoiceChips";
import { DRAWER_ROOM, Drawer } from "./Drawer";
import { DrawerMore, DrawerPair, DrawerPicks } from "./DrawerForm";
import { DrawerNote } from "./DrawerNote";
import {
  DrawerAmount,
  DrawerFacts,
  DrawerFields,
  DrawerLines,
  DrawerPeople,
  DrawerPerson,
  DrawerPhoto,
  DrawerRow,
  DrawerSection,
} from "./DrawerParts";
import { Input } from "./Input";
import { Segmented } from "./Segmented";
import { Select } from "./Select";
import { Textarea } from "./Textarea";
import { TextLink } from "./TextLink";

const meta: Meta = { title: "Web/Drawer" };
export default meta;

function JobBody() {
  return (
    <dl className="m-0 flex flex-col gap-4">
      {[
        ["Customer", "Sarah Miller · 512-201-4410"],
        ["Address", "12 Oak St, Austin, TX 78701"],
        ["Time", "Today, 10:30 AM · about 1 hr"],
      ].map(([term, value]) => (
        <div key={term} className="flex flex-col gap-0.5">
          <dt className="text-caption text-text-tertiary">{term}</dt>
          <dd className="m-0 text-body-small text-text-primary">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const footer = (
  <>
    <Button variant="secondary">Edit</Button>
    <Button icon="check">Close the job</Button>
  </>
);

export const Open: StoryObj = {
  render: () => (
    <div className="h-[600px] bg-bg-page p-6 font-sans">
      <Drawer
        defaultOpen
        title="Lockout · #1042"
        eyebrow={<Badge tone="info">In progress</Badge>}
        closeLabel="Close"
        footer={footer}
      >
        <JobBody />
      </Drawer>
    </div>
  ),
};

export const FromATrigger: StoryObj = {
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <Drawer
        title="Job #1042"
        closeLabel="Close"
        trigger={<Button variant="secondary">Open job #1042</Button>}
        footer={footer}
      >
        <JobBody />
      </Drawer>
    </div>
  ),
};

const nothing = () => undefined;

const links = (
  <>
    <ButtonLink href="tel:+15125550148" icon="phone" size="sm" variant="secondary">
      Call
    </ButtonLink>
    <ButtonLink href="sms:+15125550148" icon="message" size="sm" variant="secondary">
      Text
    </ButtonLink>
    <ButtonLink href="#map" icon="map" size="sm" variant="secondary">
      Map
    </ButtonLink>
  </>
);

const assign = (
  <Button size="sm" variant="secondary">
    Assign
  </Button>
);

function WaitingJob() {
  return (
    <>
      <DrawerSection title="Who can take it" aside="At 3:00 PM">
        <DrawerPeople>
          <DrawerPerson name="Dani" line="Free until 5:15 PM · 2 jobs today" end={assign} />
          <DrawerPerson name="Mike" line="Busy until 4:15 PM · 1 job today" end={assign} />
        </DrawerPeople>
      </DrawerSection>
      <DrawerSection title="Details">
        <DrawerFacts
          items={[
            { label: "Phone", value: <TextLink href="tel:+1">512-555-0148</TextLink> },
            {
              label: "Address",
              value: "800 Congress Ave, Austin",
              copy: { label: "Copy the address", onCopy: () => undefined, isDone: false },
            },
            { label: "Notes", value: "Lost the only key.\nParking garage, level 2.", wide: true },
          ]}
        />
      </DrawerSection>
      <DrawerSection title="History">
        <DrawerLines
          items={[
            {
              key: "2",
              label: "Waiting for accept",
              value: "now",
              look: "time",
              tone: "faint",
            },
            {
              key: "1",
              label: "Created by Avi",
              value: "1:20 PM",
              look: "time",
              tone: "strong",
            },
          ]}
        />
      </DrawerSection>
    </>
  );
}

function DoneJob() {
  return (
    <>
      <DrawerSection title="Money" aside="Cash, Dani has it">
        <DrawerAmount>$185.00</DrawerAmount>
        <DrawerLines
          items={[
            { key: "parts", label: "Parts", value: "$20.00" },
            { key: "tech", label: "Dani keeps", value: "$57.75" },
            { key: "you", label: "Dani gives you", value: "$127.25", look: "positive" },
          ]}
        />
      </DrawerSection>
      <DrawerSection title="Photo of the finished work">
        <DrawerPhoto
          line="The photo didn't load"
          action={
            <Button size="sm" variant="secondary">
              Try again
            </Button>
          }
        />
      </DrawerSection>
      <DrawerSection title="Estimate">
        <DrawerNote>No estimate on this job.</DrawerNote>
      </DrawerSection>
    </>
  );
}

const actions = [
  { label: "Cancel job", onSelect: nothing, destructive: true },
  { label: "Edit job", onSelect: nothing },
];

/** The page with its list; the panel "Kevin Brooks" is beside it or over it. */
function Panel({ modal, defaultOpen = false }: { modal: boolean; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={modal ? "" : open ? DRAWER_ROOM : ""}>
      <div className="flex min-h-[600px] flex-wrap content-start gap-2 bg-bg-page p-6 font-sans">
        <Drawer
          modal={modal}
          open={open}
          onOpenChange={setOpen}
          title="Kevin Brooks"
          eyebrow={<Badge tone="error">Needs a tech · 1042</Badge>}
          facts="Car key · Today, 3:00 PM · about 1 hr"
          links={links}
          closeLabel="Close"
          trigger={<Button variant="secondary">Open job #1042</Button>}
          main={{ label: "Send to 2 free techs", onSelect: nothing }}
          actions={actions}
          moreLabel="More"
        >
          <WaitingJob />
        </Drawer>
        <Button variant="secondary">Another job</Button>
      </div>
    </div>
  );
}

export const Beside: StoryObj = { render: () => <Panel modal={false} /> };
export const Dimmed: StoryObj = { render: () => <Panel modal /> };
export const JobOpen: StoryObj = { render: () => <Panel modal={false} defaultOpen /> };
export const JobOpenSmallScreen: StoryObj = { ...JobOpen, tags: ["small-screen"] };

export const JobDone: StoryObj = {
  render: () => (
    <div className="h-[600px] bg-bg-page p-6 font-sans">
      <Drawer
        defaultOpen
        modal={false}
        title="Sarah Miller"
        back={{ label: "Omar Haddad", here: "Job #1036", onBack: nothing }}
        eyebrow={<Badge tone="success">Done</Badge>}
        facts="Lockout · Today, 10:30 AM · Dani Reyes"
        closeLabel="Close"
        actions={[{ label: "Correct the amount", onSelect: nothing }]}
      >
        <DoneJob />
      </Drawer>
    </div>
  ),
};

export const WithBack: StoryObj = {
  render: () => (
    <div className="h-[600px] bg-bg-page p-6 font-sans">
      <Drawer
        defaultOpen
        title="Correct the amount"
        back={{ label: "Sarah Miller · #1036", onBack: nothing }}
        closeLabel="Close"
        main={{ label: "Save correction", onSelect: nothing, disabled: true }}
        actions={[{ label: "Cancel", onSelect: nothing }]}
      >
        <Input label="New amount" defaultValue="185.00" />
      </Drawer>
    </div>
  ),
};

const optionsOf = (...labels: string[]) => labels.map((label) => ({ value: label, label }));

/** The New job form (design/v4/side-panel/web-new-job, web-new-job-more). */
function NewJobForm({ isOpen = false }: { isOpen?: boolean }) {
  const [open, setOpen] = useState(isOpen);
  return (
    <DrawerFields>
      <DrawerPair>
        <Input label="Phone" defaultValue="512-201-4410" hint="4 past jobs, last $185.00" />
        <Input label="Name" defaultValue="Sarah Miller" />
      </DrawerPair>
      <Input label="Address" defaultValue="12 Oak St, Austin, TX 78701" hint="Same as last time" />
      <ChoiceChips
        label="Job type"
        choices={optionsOf("Lockout", "Rekey", "Car key", "Lock change")}
        picked="Lockout"
        onPick={nothing}
        more={{ label: "More", onMore: nothing }}
      />
      <Segmented
        field
        label="When"
        options={optionsOf("Now", "Later today", "Pick a day")}
        defaultValue="Now"
      />
      <div className="flex flex-col gap-4">
        <Segmented
          field
          label="Who gets it"
          options={optionsOf("All free techs", "One tech", "Me", "Decide later")}
          defaultValue="All free techs"
        />
        <DrawerPicks
          label="Free techs"
          items={[
            { id: "1", name: "Mike Tan", line: "Free" },
            { id: "2", name: "Dani Reyes", line: "Free until 5:15 PM" },
          ]}
        />
      </div>
      <DrawerMore
        open={open}
        onOpenChange={setOpen}
        label="Add price, notes or source"
        title="Price, notes and source"
        hideLabel="Hide"
      >
        <DrawerPair>
          <Input label="Price" defaultValue="$180.00" hint="Usually $120 to $220" />
          <Select label="Length" options={optionsOf("1 h", "1 h 30 min", "2 h", "Other")} />
        </DrawerPair>
        <Textarea label="Notes for the tech" placeholder="What should they know before they go?" />
        <Checkbox label="Urgent" hint="Techs see a red Urgent tag" />
      </DrawerMore>
    </DrawerFields>
  );
}

function NewJobPanel() {
  return (
    <div className="h-[600px] bg-bg-page font-sans">
      <Drawer
        defaultOpen
        title="New job"
        closeLabel="Close"
        footerNote="Draft saved"
        footer={
          <>
            <Button size="sm" variant="secondary">
              Cancel
            </Button>
            <Button size="sm">Send to 2 free techs</Button>
          </>
        }
      >
        <NewJobForm />
      </Drawer>
    </div>
  );
}

export const NewJob: StoryObj = { render: () => <NewJobPanel /> };
/** Out of its panel, so that all of the open part is seen. */
export const NewJobMore: StoryObj = {
  render: () => (
    <div className="w-[512px] bg-bg-surface p-6 font-sans">
      <NewJobForm isOpen />
    </div>
  ),
};
export const NewJobSmallScreen: StoryObj = { ...NewJob, tags: ["small-screen"] };

/** People to pick one from. */
export const PickAPerson: StoryObj = {
  render: () => (
    <div className="w-[512px] bg-bg-surface p-6 font-sans">
      <DrawerPicks
        label="Pick a tech"
        picked="1"
        onPick={nothing}
        items={[
          { id: "1", name: "Mike Tan", line: "Free" },
          { id: "2", name: "Dani Reyes", line: "On a job now" },
          { id: "3", name: "Bo Lind", line: "Not taking offers" },
        ]}
      />
    </div>
  ),
};

/** A form: fields with their label over them, rows, and the numbers they make (web-close-job). */
export const CloseJob: StoryObj = {
  render: () => (
    <div className="h-[600px] bg-bg-page p-6 font-sans">
      <Drawer
        defaultOpen
        title="Close the job"
        back={{ label: "Omar Haddad · #1041", onBack: nothing }}
        closeLabel="Close"
        footer={
          <>
            <Button size="sm" variant="secondary">
              Cancel
            </Button>
            <Button size="sm" icon="check">
              Close job · $130.00
            </Button>
          </>
        }
      >
        <DrawerSection>
          <DrawerFields>
            <Input label="Customer paid" start="$" defaultValue="130.00" hint="Same as the quote" />
            <Segmented
              field
              label="How"
              options={[
                { value: "cash", label: "Cash" },
                { value: "card", label: "Card" },
                { value: "zelle", label: "Zelle" },
                { value: "other", label: "Other" },
              ]}
              defaultValue="cash"
            />
          </DrawerFields>
        </DrawerSection>
        <DrawerSection>
          <DrawerRow
            icon="briefcase"
            title="Parts Dani paid for"
            line="1 part · $12.00"
            end={<TextLink>Edit</TextLink>}
          />
          <DrawerRow
            icon="camera"
            title="Photo of the finished work"
            line="Optional"
            end={<TextLink>Add</TextLink>}
          />
        </DrawerSection>
        <DrawerSection title="The split">
          <DrawerLines
            size="lg"
            items={[
              { key: "tech", label: "Dani keeps", value: "$53.30" },
              { key: "you", label: "Dani gives you", value: "$76.70", look: "positive" },
            ]}
          />
          <DrawerNote>Dani gets $12.00 back for parts, plus 35%: $41.30</DrawerNote>
        </DrawerSection>
      </Drawer>
    </div>
  ),
};
