// Web EmptyNote: over a calendar with no jobs (spec 2026-12-23-2100-empty-states).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { EmptyNote } from "./EmptyNote";

const meta: Meta = { title: "Web/EmptyNote" };
export default meta;

export const OverACalendar: StoryObj = {
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <EmptyNote
        icon="calendar"
        title="Nothing booked yet"
        body="Press a free time under a tech to add a job there."
      />
    </div>
  ),
};
