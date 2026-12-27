// Web Button: every variant, size and state (design/v4/components.png, Figma 287:448).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button, type ButtonSize, type ButtonVariant } from "./Button";

const meta: Meta = {
  title: "Web/Button",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=287-448",
  },
};
export default meta;

const VARIANTS: ButtonVariant[] = [
  "primary",
  "secondary",
  "tertiary",
  "soft",
  "destructive",
  "quietDestructive",
];
const SIZES: ButtonSize[] = ["sm", "md", "xl"];

// Hover and pressed drawn with their classes, so the screenshot shows them without a mouse.
const HOVER: Record<ButtonVariant, string> = {
  primary: "bg-action-primary-hover",
  secondary: "bg-bg-selected",
  tertiary: "bg-bg-brand-subtle",
  soft: "bg-bg-brand-subtle",
  destructive: "bg-action-destructive-pressed",
  quietDestructive: "bg-status-danger-bg",
};
const STATES = ["Default", "Hover", "Pressed", "Focus", "Disabled"] as const;

function stateClass(variant: ButtonVariant, state: (typeof STATES)[number]): string | undefined {
  if (state === "Hover") return HOVER[variant];
  if (state === "Pressed") return `${HOVER[variant]} scale-[0.97]`;
  if (state === "Focus") return "ring-4 ring-focus-ring";
  return undefined;
}

export const Variants: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      {VARIANTS.map((variant) => (
        <div key={variant} className="flex flex-col gap-3">
          <p className="m-0 text-caption text-text-tertiary">{variant}</p>
          {SIZES.map((size) => (
            <div key={size} className="flex flex-wrap items-center gap-3">
              {STATES.map((state) => (
                <Button
                  key={state}
                  variant={variant}
                  size={size}
                  icon="plus"
                  disabled={state === "Disabled"}
                  className={stateClass(variant, state)}
                >
                  {state}
                </Button>
              ))}
            </div>
          ))}
        </div>
      ))}
      <div className="flex items-center gap-3">
        <Button>No icon</Button>
        <Button icon="check" loading loadingLabel="Closing">
          Close job
        </Button>
        <Button variant="secondary" size="sm">
          Previous
        </Button>
        <Button variant="secondary" size="sm">
          Next
        </Button>
      </div>
    </div>
  ),
};
