// Door of the do-now feature (B764): the Do it now button of a job on Today, and its dialog. The rows'
// words import this door, so the parts are required on first render: vitest never loads React Native.
import { type ComponentProps, createElement } from "react";
import type * as Parts from "./components/DoNow";

export { type NowJob, nowJob } from "./now-job";

const parts = () => require("./components/DoNow") as typeof Parts;

export function DoNowButton(props: ComponentProps<typeof Parts.DoNowButton>) {
  return createElement(parts().DoNowButton, props);
}

export function DoNowDialog(props: ComponentProps<typeof Parts.DoNowDialog>) {
  return createElement(parts().DoNowDialog, props);
}
