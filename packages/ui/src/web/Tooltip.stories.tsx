// Web Tooltip: hover or tab to a button to see its words. NoticePanel: the bell, open.
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { useRef } from "react";
import { Button } from "./Button";
import { Menu } from "./Menu";
import { NoticeBell, NoticePanel, NoticeRow } from "./NoticePanel";
import { TextLink } from "./TextLink";
import { Tooltip } from "./Tooltip";

const nothing = () => undefined;
const meta: Meta = { title: "Web/Tooltip" };
export default meta;

export const Default: StoryObj = {
  render: () => (
    <div className="flex h-[120px] items-center gap-4 bg-bg-page p-6 font-sans">
      <Button variant="secondary" icon="menu" aria-label="Open menu" />
      <Menu label="Job actions" items={[{ label: "Open job", onSelect: nothing }]} />
      <Tooltip words="Alexandria Montgomery" more="Car key, 77 Short Hills Rd" onlyIfCut>
        <button type="button" className="w-24 truncate">
          Alexandria Montgomery
        </button>
      </Tooltip>
    </div>
  ),
};

function OpenBell() {
  const bell = useRef<HTMLButtonElement>(null);
  return (
    <div className="flex h-[320px] justify-end bg-bg-page p-6">
      <div className="relative">
        <NoticeBell
          ref={bell}
          label="Notifications"
          news={{ count: 2, words: "2 new" }}
          panelId="notices"
          onPress={nothing}
        />
        <NoticePanel
          id="notices"
          title="Notifications"
          action={<TextLink>Mark all read</TextLink>}
          close={{ label: "Close notifications", onClose: nothing }}
        >
          <ul className="m-0 list-none p-0">
            <NoticeRow title="A tech took the job" line="Car key" time="2 min" news="Unread" />
            <NoticeRow title="Nobody took the job yet" line="Rekey" time="9 min" news="Unread" />
            <NoticeRow title="A job is done" line="House lockout" time="2 h" />
          </ul>
        </NoticePanel>
      </div>
    </div>
  );
}
export const Notices: StoryObj = { render: () => <OpenBell /> };
