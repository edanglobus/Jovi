// Web DataTable: rows in pages and the empty look (Figma 303:1709), then the picked v4 Jobs table
// with groups (design/v4/jobs-table*.png, Figma 327:2679, 327:3255, 327:3868).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useState } from "react";
import { Avatar } from "./Avatar";
import { Badge, type BadgeTone } from "./Badge";
import { Button } from "./Button";
import { DataTable } from "./DataTable";
import { DataTableText, type DataTableTextProps } from "./DataTableText";
import type { DataTableColumn, DataTableGroup, DataTableTotals } from "./data-table-types";
import { EmptyRow } from "./EmptyRow";
import { EmptyState } from "./EmptyState";
import { Menu } from "./Menu";

const FIGMA = "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=";

const meta: Meta = {
  title: "Web/DataTable",
  parameters: {
    design: `${FIGMA}303-1709`,
  },
};
export default meta;

type Job = {
  id: string;
  when: string;
  customer: string;
  phone: string;
  type: string;
  tech: string;
  status: string;
  tone: BadgeTone;
  amount: string;
  canceled?: boolean;
};

const JOBS: Job[] = [
  {
    id: "1042",
    when: "Today, 10:30 AM",
    customer: "Sarah Miller",
    phone: "(512) 201-4410",
    type: "Lockout",
    tech: "Dani Reyes",
    status: "In progress",
    tone: "info",
    amount: "$185.00",
  },
  {
    id: "1041",
    when: "Today, 9:00 AM",
    customer: "James Carter",
    phone: "(512) 334-8120",
    type: "Rekey, 4 locks",
    tech: "Mike Tan",
    status: "Done",
    tone: "success",
    amount: "$240.00",
  },
  {
    id: "1040",
    when: "Today, 1:30 PM",
    customer: "Linda Park",
    phone: "(737) 555-0142",
    type: "Smart lock install",
    tech: "Carlos Mendez",
    status: "Scheduled",
    tone: "neutral",
    amount: "$320.00",
  },
  {
    id: "1039",
    when: "Today, 3:00 PM",
    customer: "Kevin Brooks",
    phone: "(512) 870-2291",
    type: "Car key",
    tech: "",
    status: "Needs a tech",
    tone: "warning",
    amount: "$150.00",
  },
  {
    id: "1038",
    when: "Yesterday, 4:15 PM",
    customer: "Ana Lopez",
    phone: "(512) 640-7718",
    type: "Safe opening",
    tech: "Dani Reyes",
    status: "Paid",
    tone: "success",
    amount: "$410.00",
  },
  {
    id: "1037",
    when: "Yesterday, 11:00 AM",
    customer: "Tom Becker",
    phone: "(737) 290-3355",
    type: "Door repair",
    tech: "Mike Tan",
    status: "Canceled",
    tone: "error",
    amount: "$0.00",
    canceled: true,
  },
  {
    id: "1036",
    when: "Dec 19, 2:00 PM",
    customer: "Grace Kim",
    phone: "(512) 418-6604",
    type: "Lock change",
    tech: "Carlos Mendez",
    status: "Paid",
    tone: "success",
    amount: "$95.00",
  },
];

function TwoLines({ top, bottom }: { top: string; bottom: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-body-small text-text-primary">{top}</span>
      <span className="text-body-small text-text-tertiary">{bottom}</span>
    </div>
  );
}

// Fixed widths: columns stay put when fonts render a little wider or narrower (CI vs local).
const COLUMNS: DataTableColumn<Job>[] = [
  {
    id: "job",
    header: "Job",
    width: 210,
    cell: (job) => <TwoLines top={`#${job.id}`} bottom={job.when} />,
  },
  {
    id: "customer",
    header: "Customer",
    width: 226,
    cell: (job) => (
      <div className="flex items-center gap-3">
        <Avatar name={job.customer} />
        <TwoLines top={job.customer} bottom={job.phone} />
      </div>
    ),
  },
  {
    id: "type",
    header: "Job type",
    width: 180,
    cell: (job) => <span className="text-text-secondary">{job.type}</span>,
  },
  {
    id: "tech",
    header: "Tech",
    width: 200,
    cell: (job) =>
      job.tech ? (
        <div className="flex items-center gap-2">
          <Avatar name={job.tech} size="sm" />
          <span className="text-text-secondary">{job.tech}</span>
        </div>
      ) : (
        <Button variant="secondary" size="sm" icon="user">
          Assign
        </Button>
      ),
  },
  {
    id: "status",
    header: "Status",
    width: 150,
    cell: (job) => <Badge tone={job.tone}>{job.status}</Badge>,
  },
  {
    id: "amount",
    header: "Amount",
    align: "end",
    width: 100,
    cell: (job) => (
      <span
        className={job.canceled ? "text-text-disabled tabular-nums line-through" : "tabular-nums"}
      >
        {job.amount}
      </span>
    ),
  },
  {
    id: "actions",
    header: "",
    align: "end",
    cell: (job) => (
      <Menu
        label={`Actions for job #${job.id}`}
        items={[
          { label: "Open job", onSelect: () => undefined },
          { label: "Cancel job", onSelect: () => undefined, destructive: true },
        ]}
      />
    ),
  },
];

const labels = {
  pageLabel: (page: number, count: number) => `Page ${page} of ${count}`,
  previousLabel: "Previous",
  nextLabel: "Next",
};

export const Jobs: StoryObj = {
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <DataTable
        label="All jobs"
        columns={COLUMNS}
        rows={JOBS}
        rowId={(job) => job.id}
        page={1}
        pageCount={19}
        pageSize={7}
        onPageChange={() => undefined}
        {...labels}
        selection={{
          selectAllLabel: "Select all jobs",
          rowLabel: (job) => `Select job #${job.id}`,
          selected: ["1039"],
        }}
        header={
          <div className="flex items-center gap-3">
            <h2 className="m-0 text-title text-text-primary">All jobs</h2>
            <span className="text-caption text-text-tertiary">128 jobs</span>
            <span className="flex-1" />
            <Menu
              label="Table actions"
              items={[{ label: "Export", onSelect: () => undefined, icon: "download" }]}
            />
          </div>
        }
      />
    </div>
  ),
};

/** A list that only starts: `next` is the row after the ones that are there (Team with the owner). */
export const Next: StoryObj = {
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <DataTable
        label="All people"
        columns={[
          {
            id: "name",
            header: "Name",
            outline: "person",
            cell: (row: { name: string }) => row.name,
          },
          { id: "status", header: "Status", outline: "line", width: 160, cell: () => "Active" },
        ]}
        rows={OWNER}
        rowId={(row) => row.name}
        outline
        next={
          <EmptyRow
            icon="user"
            title="Your first tech goes here"
            body="Send a link by text, WhatsApp or email."
          >
            <Button variant="secondary" size="sm" icon="plus">
              Invite a tech
            </Button>
          </EmptyRow>
        }
      />
    </div>
  ),
};
const OWNER = [{ name: "Avi Cohen" }];

export const Empty: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <DataTable
        label="All jobs"
        columns={COLUMNS}
        rows={[]}
        rowId={(job) => job.id}
        {...labels}
        outline
        empty={
          <EmptyRow
            title="Your first job goes here"
            body="When a customer calls, add the job and send it to a tech."
          >
            <Button variant="secondary" size="sm" icon="plus">
              New job
            </Button>
          </EmptyRow>
        }
      />
      <DataTable
        label="Jobs that match"
        columns={COLUMNS}
        rows={[]}
        rowId={(job) => job.id}
        {...labels}
        empty={
          <EmptyState
            title="No jobs match these filters"
            body="Try another search or clear your filters to see more jobs."
          >
            <Button variant="secondary">Clear filters</Button>
          </EmptyState>
        }
      />
    </div>
  ),
};

type GroupedJob = {
  id: string;
  customer: string;
  work: string;
  when: DataTableTextProps;
  /** Under 900 px: the time and the day on one line. */
  shortWhen: string;
  late?: boolean;
  tech?: string;
  status: string;
  tone: BadgeTone;
  amount: DataTableTextProps;
  action?: string;
};

const paid = (top: string): DataTableTextProps => ({ top, bottom: "Paid" });
const quote = (top: string): DataTableTextProps => ({ top, bottom: "Quote" });

const GROUPS: DataTableGroup<GroupedJob>[] = [
  {
    id: "needs-you",
    title: "Needs you",
    total: "3 jobs · $565.00",
    rows: [
      {
        id: "1039",
        customer: "Kevin Brooks",
        work: "Car key · 88 Elm St",
        when: { top: "3:00 PM", bottom: "Today, in 50 min" },
        shortWhen: "3:00 PM · in 50 min",
        status: "Needs a tech",
        tone: "warning",
        amount: quote("$150.00"),
        action: "Assign tech",
      },
      {
        id: "1040",
        customer: "Linda Park",
        work: "Smart lock install · 410 Lake Ave",
        when: { top: "1:30 PM", bottom: "Today, 40 min late", tone: "error" },
        shortWhen: "1:30 PM · 40 min late",
        late: true,
        tech: "Carlos Mendez",
        status: "On the way",
        tone: "info",
        amount: quote("$320.00"),
        action: "Call Carlos",
      },
      {
        id: "1036",
        customer: "Grace Kim",
        work: "Lock change · 7 Cedar Ct",
        when: { top: "2:00 PM", bottom: "Sat, Dec 19" },
        shortWhen: "2:00 PM · Sat, Dec 19",
        tech: "Carlos Mendez",
        status: "Done",
        tone: "success",
        amount: { top: "$95.00", bottom: "Unpaid", tone: "warning" },
        action: "Mark paid",
      },
    ],
  },
  {
    id: "today",
    title: "Rest of today",
    total: "3 jobs · $555.00",
    rows: [
      {
        id: "1041",
        customer: "James Carter",
        work: "Rekey, 4 locks · 23 Pine Rd",
        when: { top: "9:00 AM", bottom: "Today" },
        shortWhen: "9:00 AM",
        tech: "Mike Tan",
        status: "Done",
        tone: "success",
        amount: paid("$240.00"),
      },
      {
        id: "1042",
        customer: "Sarah Miller",
        work: "Lockout · 12 Oak St",
        when: { top: "10:30 AM", bottom: "Today" },
        shortWhen: "10:30 AM",
        tech: "Dani Reyes",
        status: "Done",
        tone: "success",
        amount: paid("$185.00"),
      },
      {
        id: "1043",
        customer: "Omar Haddad",
        work: "Rekey, 2 locks · 5 Hill Dr",
        when: { top: "5:15 PM", bottom: "Today" },
        shortWhen: "5:15 PM",
        tech: "Dani Reyes",
        status: "Accepted",
        tone: "neutral",
        amount: quote("$130.00"),
      },
    ],
  },
  {
    id: "yesterday",
    title: "Yesterday",
    total: "2 jobs · $410.00",
    rows: [
      {
        id: "1037",
        customer: "Tom Becker",
        work: "Door repair · 61 Main St",
        when: { top: "11:00 AM", bottom: "Mon, Dec 21" },
        shortWhen: "11:00 AM · Mon, Dec 21",
        tech: "Mike Tan",
        status: "Canceled",
        tone: "error",
        amount: { top: "No charge", muted: true },
      },
      {
        id: "1038",
        customer: "Ana Lopez",
        work: "Safe opening · 9 River Ln",
        when: { top: "4:15 PM", bottom: "Mon, Dec 21" },
        shortWhen: "4:15 PM · Mon, Dec 21",
        tech: "Dani Reyes",
        status: "Done",
        tone: "success",
        amount: paid("$410.00"),
      },
    ],
  },
];

const TOTALS: DataTableTotals = {
  items: [
    { label: "Jobs", value: "8" },
    { label: "Total", value: "$1,530.00" },
    { label: "Paid", value: "$835.00", tone: "success" },
    { label: "Unpaid", value: "$95.00", tone: "warning" },
    { label: "Still to do", value: "$600.00" },
  ],
  short: "8 jobs · $835 paid · $95 unpaid",
};

/** With a job open beside the list there is less room: only the tech's avatar, no row button. */
function groupColumns(narrow: boolean): DataTableColumn<GroupedJob>[] {
  return [
    {
      id: "customer",
      header: "Customer and job",
      width: narrow ? 204 : 314,
      cell: (job) => <DataTableText top={job.customer} bottom={job.work} />,
    },
    {
      id: "when",
      header: "When",
      width: narrow ? 118 : 144,
      cell: (job) => <DataTableText {...job.when} />,
    },
    {
      id: "tech",
      header: "Tech",
      width: narrow ? 36 : 164,
      cell: (job) => {
        if (!job.tech) return <DataTableText top={narrow ? "None" : "No tech yet"} muted />;
        return (
          <div className="flex items-center gap-2">
            <Avatar name={job.tech} size="sm" />
            {narrow ? null : <span className="text-text-secondary">{job.tech}</span>}
          </div>
        );
      },
    },
    {
      id: "status",
      header: "Status",
      width: narrow ? 95 : 120,
      cell: (job) => <Badge tone={job.tone}>{job.status}</Badge>,
    },
    {
      id: "amount",
      header: "Amount",
      align: "end",
      width: 92,
      cell: (job) => <DataTableText {...job.amount} />,
    },
  ];
}

function GroupsTable({ startOpenId }: { startOpenId?: string }) {
  const [openId, setOpenId] = useState(startOpenId);
  const narrow = startOpenId !== undefined;
  return (
    <DataTable
      label="All jobs"
      columns={groupColumns(narrow)}
      groups={GROUPS}
      rowId={(job) => job.id}
      totals={TOTALS}
      rowOpen={{
        label: (job) => `Open job for ${job.customer}`,
        onOpen: (job) => setOpenId(job.id),
        openId,
      }}
      {...(!narrow && {
        rowAction: {
          columnLabel: "Next step",
          forRow: (job: GroupedJob) =>
            job.action
              ? {
                  label: job.action,
                  name: `${job.action}, ${job.customer}`,
                  onSelect: () => undefined,
                }
              : null,
        },
      })}
      card={(job) => ({
        start: <DataTableText top={job.customer} bottom={job.work} />,
        end: <DataTableText {...job.amount} />,
        note: job.late ? <DataTableText top={job.shortWhen} tone="error" /> : job.shortWhen,
        status: <Badge tone={job.tone}>{job.status}</Badge>,
      })}
      footerNote="8 of 8 jobs from the last 7 days"
      loadMore={{ label: "Show older jobs", onLoad: () => undefined }}
    />
  );
}

export const Groups: StoryObj = {
  parameters: { design: `${FIGMA}327-2679` },
  render: () => (
    <div className="bg-bg-page p-6 font-sans max-[900px]:p-0">
      <GroupsTable />
    </div>
  ),
};

/** The same story on a 390 px window: `visual/stories.spec.ts` reads the tag. */
export const GroupsSmallScreen: StoryObj = {
  ...Groups,
  tags: ["small-screen"],
  parameters: { design: `${FIGMA}327-3868` },
};

export const JobOpen: StoryObj = {
  parameters: { design: `${FIGMA}327-3255` },
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <div className="w-[715px]">
        <GroupsTable startOpenId="1039" />
      </div>
    </div>
  ),
};
