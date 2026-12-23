// Web PhonePreview: a headline over a phone (design v4 login 362:4799).
import type { Meta, StoryObj } from "@storybook/react-native-web-vite";
import { PhonePreview } from "./PhonePreview";

// A plain shape stands in for the app picture: the apps own theirs.
const phone = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 438 924"><rect width="438" height="924" rx="66" fill="black"/><rect x="11" y="11" width="416" height="902" rx="56" fill="white"/></svg>',
)}`;

const figure = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90"><circle cx="45" cy="45" r="36" fill="gray"/></svg>',
)}`;

const meta: Meta = {
  title: "Web/PhonePreview",
  parameters: {
    design: "https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk/Jovi?node-id=362-4799",
  },
};
export default meta;

export const Panel: StoryObj = {
  render: () => (
    <div className="flex h-[720px] max-w-[748px] bg-bg-surface p-3">
      <PhonePreview
        title="See what needs you, then get on with the day."
        src={phone}
        width={438}
        height={924}
      />
    </div>
  ),
};

export const WithSomeoneBeside: StoryObj = {
  render: () => (
    <div className="flex h-[720px] max-w-[748px] bg-bg-surface p-3">
      <PhonePreview
        title="See what needs you, then get on with the day."
        src={phone}
        width={438}
        height={924}
        beside={<img src={figure} alt="" width={440} height={440} />}
      />
    </div>
  ),
};
