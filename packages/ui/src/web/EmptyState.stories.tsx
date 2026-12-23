// Web EmptyState: nothing yet, and no match for a filter (design/v4/v0-release/web-jobs-empty.png).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { figure } from "../../testing/story-pictures";
import { Button } from "./Button";
import { Card } from "./Card";
import { EmptyState } from "./EmptyState";

const meta: Meta = { title: "Web/EmptyState" };
export default meta;

export const Kinds: StoryObj = {
  render: () => (
    <div className="flex flex-col gap-6 bg-bg-page p-6 font-sans">
      <Card className="p-0">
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
      </Card>
      <Card className="p-0">
        <EmptyState
          title="No jobs match “oak street” and Done"
          body="Try fewer filters or check the spelling."
        >
          <Button variant="tertiary">Clear filters</Button>
        </EmptyState>
      </Card>
    </div>
  ),
};

export const WithAPicture: StoryObj = {
  render: () => (
    <div className="bg-bg-page p-6 font-sans">
      <Card className="p-0">
        <EmptyState
          picture={<img src={figure.uri} alt="" width={360} height={360} />}
          title="Quiet. Too quiet."
          body="When a customer calls, add the job here and send it to a tech."
        >
          <Button variant="secondary" icon="plus">
            New job
          </Button>
        </EmptyState>
      </Card>
    </div>
  ),
};
