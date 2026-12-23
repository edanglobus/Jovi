// Web Segmented control: two and three options, disabled (Figma 287:36).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Segmented } from "./Segmented";

const meta: Meta = {
  title: "Web/Segmented",
  parameters: { design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-36" },
};
export default meta;

export const States: StoryObj = {
  render: () => (
    <div className="flex flex-col items-start gap-4 bg-bg-page p-6 font-sans">
      <Segmented
        label="View"
        options={[
          { value: "week", label: "Week" },
          { value: "month", label: "Month" },
        ]}
        defaultValue="week"
      />
      <Segmented
        label="Range"
        options={[
          { value: "day", label: "Day" },
          { value: "week", label: "Week" },
          { value: "month", label: "Month" },
        ]}
        defaultValue="month"
      />
      <Segmented
        label="Disabled"
        options={[
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ]}
        defaultValue="on"
        disabled
      />
    </div>
  ),
};

/** Too narrow for its options: one line that scrolls sideways. */
export const Scrolls: StoryObj = {
  tags: ["small-screen"],
  render: () => (
    <div className="bg-bg-page p-4 font-sans">
      <Segmented
        label="Jobs view"
        options={[
          { value: "all", label: "All jobs" },
          { value: "needs", label: "Needs you 5" },
          { value: "progress", label: "In progress" },
          { value: "canceled", label: "Canceled" },
        ]}
        defaultValue="all"
      />
    </div>
  ),
};

/** `fill`: a form's row, in equal parts; a long word takes the room it needs on a phone. */
export const Fill: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-4 bg-bg-surface p-6 font-sans">
      {["w-[512px]", "w-[358px]"].map((width) => (
        <div key={width} className={width}>
          <Segmented
            fill
            label="Who gets it"
            options={[
              { value: "free", label: "All free techs" },
              { value: "one", label: "One tech" },
              { value: "me", label: "Me" },
              { value: "none", label: "Decide later" },
            ]}
            defaultValue="free"
          />
        </div>
      ))}
    </div>
  ),
};
