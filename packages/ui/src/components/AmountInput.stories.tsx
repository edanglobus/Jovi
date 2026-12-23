// Phone AmountInput and MoneyLines as Close the job shows them (design v4, Figma 334:3272).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { AmountInput } from "./AmountInput";
import { Button } from "./Button";
import { Card } from "./Card";
import { CountRow } from "./CountRow";
import { GroupCard } from "./GroupCard";
import { ListRow } from "./ListRow";
import { MoneyLines } from "./MoneyLines";
import { Segmented } from "./Segmented";
import { SheetPage } from "./SheetPage";
import { TextLink } from "./TextLink";

const meta: Meta = {
  title: "Phone/AmountInput",
  parameters: {
    layout: "fullscreen",
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=334-3272",
  },
};
export default meta;

const noop = () => undefined;
const FULL = { height: "100vh" as unknown as number };

export const CloseTheJob: StoryObj = {
  render: () => (
    <View style={FULL}>
      <SheetPage
        title="Close the job"
        subtitle="#1042"
        action={{ label: "Cancel", onPress: noop }}
        bottomInset={34}
        footer={<Button icon="check">Close job · $185.00</Button>}
      >
        <Card>
          <View className="gap-4">
            <AmountInput
              label="Customer paid"
              value="$185.00"
              placeholder="$0.00"
              onChangeText={noop}
            />
            <Segmented
              label="How they paid"
              value="cash"
              options={[
                { value: "cash", label: "Cash" },
                { value: "card", label: "Card" },
                { value: "zelle", label: "Zelle" },
                { value: "other", label: "Other" },
              ]}
            />
            <Segmented
              field
              label="Who has the money?"
              value="tech"
              options={[
                { value: "tech", label: "I have it" },
                { value: "business", label: "The business has it" },
              ]}
            />
          </View>
        </Card>
        <GroupCard>
          <ListRow
            icon="briefcase"
            title="Parts you paid for"
            line="1 part · $12.00"
            end={<TextLink>Edit</TextLink>}
          />
          <ListRow
            icon="camera"
            title="Photo of the finished work"
            line="Optional"
            end={<TextLink>Add</TextLink>}
          />
        </GroupCard>
        <Card>
          <MoneyLines
            lines={[
              { key: "keep", label: "You keep", amount: "$72.55", look: "positive" },
              { key: "give", label: "You give the business", amount: "$112.45" },
            ]}
            note="$12.00 back for parts, plus 35%: $60.55"
          />
        </Card>
      </SheetPage>
    </View>
  ),
};

export const PartsOpen: StoryObj = {
  render: () => (
    <View className="gap-4 bg-bg-page p-4" style={{ width: 360 }}>
      <AmountInput label="Customer paid" value="" placeholder="$0.00" onChangeText={noop} />
      <GroupCard>
        {["Key blank", "Deadbolt with a long name that wraps"].map((name, index) => (
          <View key={name} className="p-4">
            <CountRow
              title={name}
              line="$6.40 each · I paid"
              count={index + 1}
              onLess={noop}
              onMore={noop}
              onRemove={noop}
              words={{
                remove: "Remove",
                less: `One less: ${name}`,
                more: `One more: ${name}`,
                removeNamed: `Remove ${name}`,
              }}
            />
          </View>
        ))}
      </GroupCard>
    </View>
  ),
};
