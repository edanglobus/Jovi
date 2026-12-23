// Phone SheetPage (design/v4/ux-review/phone-assign-tech.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { View } from "react-native";
import { Button } from "./Button";
import { GroupCard } from "./GroupCard";
import { Input } from "./Input";
import { ListRow } from "./ListRow";
import { NoteBox } from "./NoteBox";
import { SheetPage } from "./SheetPage";

const meta: Meta = {
  title: "Phone/SheetPage",
  parameters: {
    layout: "fullscreen",
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=331-3092",
  },
};
export default meta;

const FULL = { height: "100vh" as unknown as number };

const assign = (name: string, variant: "secondary" | "tertiary") => (
  <Button variant={variant} size="sm" aria-label={`Assign to ${name}`}>
    Assign
  </Button>
);

export const Full: StoryObj = {
  render: () => (
    <View style={FULL}>
      <SheetPage
        title="Who should take it?"
        subtitle="Kevin Brooks · Car key · 3:00 PM, about 1 hr"
        note="Assign gives it to one tech now. An offer goes to the first who accepts."
        bottomInset={34}
      >
        <GroupCard>
          <ListRow
            avatar="Carlos Mendez"
            title="Carlos Mendez"
            line="Free at 3:00 · 1 job today"
            end={assign("Carlos Mendez", "secondary")}
          />
          <ListRow
            avatar="Mike Tan"
            title="Mike Tan"
            line="Free at 3:00 · 1 job today"
            end={assign("Mike Tan", "secondary")}
          />
          <ListRow
            avatar="Dani Reyes"
            title="Dani Reyes"
            line="Busy 2:30 to 4:00 PM"
            tone="warning"
            end={assign("Dani Reyes", "tertiary")}
          />
        </GroupCard>
        <Button>Offer to both free techs</Button>
      </SheetPage>
    </View>
  ),
};

const noop = () => undefined;

/** design/v4/invite-tech/phone-invite-whatsapp.png */
export const WithAction: StoryObj = {
  render: () => (
    <View style={FULL}>
      <SheetPage title="Invite a tech" action={{ label: "Cancel", onPress: noop }} bottomInset={34}>
        <Input label="Name" defaultValue="Luis Perez" />
        <NoteBox title="Message, ready to send">
          Bright Home Services invited you to join the team on Servlex: your join link
        </NoteBox>
        <Button>Open WhatsApp</Button>
      </SheetPage>
    </View>
  ),
};

export const WithFooter: StoryObj = {
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=331-3368",
  },
  render: () => (
    <View style={FULL}>
      <SheetPage
        title="New job"
        titleEnd="Draft saved"
        footer={<Button>Send job to 2 free techs</Button>}
        bottomInset={34}
      >
        <Input label="Phone" hint="Sarah Miller · 3 past jobs, last $180" />
        <Input label="Address" hint="Same as last time" />
        <Input label="Price" hint="Usually $120 to $220" />
        <Input label="Apt or gate" />
        <Input label="Email" />
        <Input label="Notes for the tech" multiline />
        <Input label="Minutes" />
        <Input label="Name" />
      </SheetPage>
    </View>
  ),
};
