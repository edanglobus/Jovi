// Web LineItems: a form and a read only card, wide and as a phone shows it (Figma 309:2705).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { Button } from "./Button";
import { Input } from "./Input";
import { LineItems } from "./LineItems";

const meta: Meta = {
  title: "Web/LineItems",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=309-2705",
  },
};
export default meta;

const LABELS = { item: "Item", quantity: "Qty", price: "Price", total: "Total" };
const LINES = [
  { id: "1", item: "Site visit", quantity: "2", price: "$45.00", total: "$90.00" },
  { id: "2", item: "Materials, model A, white", quantity: "1", price: "$249.00", total: "$249.00" },
  { id: "3", item: "Labor", quantity: "1", price: "$95.00", total: "$95.00" },
];
const TOTALS = [
  { label: "Subtotal", value: "$434.00" },
  { label: "Tax 8.25%", value: "$35.81" },
  { label: "Total", value: "$469.81", strong: true },
];

const Form = () => (
  <LineItems
    label="Items"
    labels={LABELS}
    rows={LINES.map((line, at) => ({
      ...line,
      item: <Input label="Item" hideLabel defaultValue={line.item} />,
      quantity: <Input label="Quantity" hideLabel align="end" defaultValue={line.quantity} />,
      price: (
        <Input
          label="Price"
          hideLabel
          align="end"
          defaultValue={line.price}
          error={at === 1 ? "Type a price" : undefined}
        />
      ),
      remove: { label: `Remove ${line.item}`, onRemove: () => undefined },
    }))}
    add={
      <Button variant="tertiary" size="sm" icon="plus">
        Add item
      </Button>
    }
    totals={TOTALS}
    note="Save to see the new total"
  />
);

export const Wide: StoryObj = {
  render: () => (
    <div className="flex w-[808px] flex-col gap-6 bg-bg-page p-6 font-sans">
      <Form />
      <LineItems label="Items" labels={LABELS} rows={LINES} totals={TOTALS} />
    </div>
  ),
};

export const Narrow: StoryObj = {
  render: () => (
    <div className="flex w-[390px] flex-col gap-6 bg-bg-page p-4 font-sans">
      <Form />
      <LineItems label="Items" labels={LABELS} rows={LINES} totals={TOTALS} />
    </div>
  ),
};

/** On a card of the page's own, as on an invoice (Figma 309:3183). */
export const Plain: StoryObj = {
  render: () => (
    <div className="w-[760px] bg-bg-surface p-10 font-sans">
      <LineItems plain label="Items" labels={LABELS} rows={LINES} totals={TOTALS} />
    </div>
  ),
};
