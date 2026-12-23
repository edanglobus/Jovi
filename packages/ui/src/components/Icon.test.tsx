// B340: the phone door's Icon (Lucide on react-native-svg), rendered through react-native-web as
// in Storybook. react-native-web leaves I18nManager.isRTL unset, so the tests set it.
import { renderToStaticMarkup } from "react-dom/server";
import { I18nManager } from "react-native";
import { afterEach, describe, expect, it } from "vitest";
import { JOB_TYPE_ICONS, type JobTypeIconName } from "../icons/job-type-names";
import { ICONS, type IconName } from "../icons/names";
import { colors } from "../tokens";
import { Icon } from "./Icon";
import { Names } from "./Icon.stories";

const html = (node: React.ReactElement) => renderToStaticMarkup(node);
const NAMES = Object.keys(ICONS) as IconName[];
const MIRROR = "transform:scaleX(-1)";

function setRtl(on: boolean) {
  Object.defineProperty(I18nManager, "isRTL", { value: on, configurable: true });
}

afterEach(() => setRtl(false));

describe("@jovi/ui Icon (phone)", () => {
  it('Given <Icon name="home" /> with no color, then it draws in colors.ink at 20 px (the phone default until B350)', () => {
    const svg = html(<Icon name="home" />);
    expect(svg).toContain("lucide-house");
    expect(svg).toContain(`stroke="${colors.ink}"`);
    expect(svg).toContain('width="20"');
  });

  it("Given right-to-left, then chevron-back, chevron-forward and undo are mirrored and home is not; given left-to-right, then none is", () => {
    setRtl(true);
    for (const name of ["chevron-back", "chevron-forward", "undo"] as const) {
      expect(html(<Icon name={name} />), name).toContain(MIRROR);
    }
    expect(html(<Icon name="home" />)).not.toContain(MIRROR);
    setRtl(false);
    for (const name of NAMES) expect(html(<Icon name={name} />), name).not.toContain(MIRROR);
  });

  it("Given a trade or job type icon (B471), then it draws its own Lucide file", () => {
    for (const name of Object.keys(JOB_TYPE_ICONS) as JobTypeIconName[]) {
      expect(html(<Icon name={name} />), name).toContain(`lucide-${JOB_TYPE_ICONS[name].lucide}`);
    }
  });

  it("Given the Storybook Components/Icon story, then it shows every name in the name map", () => {
    const story = html((Names.render as () => React.ReactElement)());
    for (const name of NAMES) expect(story, name).toContain(html(<Icon name={name} />));
  });
});
