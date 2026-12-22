// Web DataTable: the v4 Jobs table (design/v4/screens-ledger.png, Figma 303:1709) and its empty look.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Avatar } from "./Avatar";
import { Badge, type BadgeTone } from "./Badge";
import { Button } from "./Button";
import { DataTable, type DataTableColumn } from "./DataTable";
import { EmptyState } from "./EmptyState";
import { Menu } from "./Menu";

const meta: Meta = {
  title: "Web/DataTable",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=303-1709",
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

export const Empty: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <DataTable
        label="All jobs"
        columns={COLUMNS}
        rows={[]}
        rowId={(job) => job.id}
        {...labels}
        empty={
          <EmptyState
            icon="briefcase"
            title="No jobs yet"
            body="When a customer calls, add the job and send it to a tech. You can also bring in old jobs from Excel."
          >
            <Button variant="secondary" icon="plus">
              New job
            </Button>
            <Button variant="tertiary">How jobs work</Button>
          </EmptyState>
        }
      />
    </div>
  ),
};
