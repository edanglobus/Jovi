// Web CalendarList: today as an owner sees it on a phone's web page, finished jobs away.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { CalendarList, type CalendarListJob } from "./CalendarList";

const nothing = () => undefined;

const job = (title: string, time: string, parts: Partial<CalendarListJob>): CalendarListJob => ({
  id: title,
  title,
  time,
  line: "Rekey, 14 Park Row, Springfield",
  look: "taken",
  onOpen: nothing,
  ...parts,
});

const meta: Meta = { title: "Web/CalendarList" };
export default meta;

export const Default: StoryObj = {
  render: () => (
    <div className="max-w-[390px] bg-bg-page p-4 font-sans">
      <CalendarList
        label="December 27 to January 2"
        days={[
          {
            id: "2026-12-27",
            title: "Today",
            done: { words: "5 done", action: "Show", isOpen: false, onToggle: nothing },
            started: [
              job("Rosa Diaz", "11:30 AM", {
                tech: "Dana Brooks",
                status: { words: "Arrived", tone: "info" },
              }),
            ],
            now: "12:02 PM",
            ahead: [
              job("Kevin Brooks", "1:00 PM", {
                look: "open",
                status: { words: "Needs a tech", tone: "warning" },
                button: { label: "Assign", name: "Assign Kevin Brooks", onSelect: nothing },
              }),
              job("Omar Haddad", "5:15 PM", { tech: "Chris Walker" }),
            ],
          },
          { id: "2026-12-28", title: "Tomorrow", empty: "0 jobs", started: [], ahead: [] },
        ]}
      />
    </div>
  ),
};
