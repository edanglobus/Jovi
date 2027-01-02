// The frame of a page under a tab (B820): one way back that names the page behind it, and a large title.
import { NewGroups, TabPage, type TabPageProps } from "@jovi/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsNewLook } from "../../appearance";
import { type PageParent, usePageBack } from "../hooks/use-page-back";

type Props = Omit<TabPageProps, "back" | "topInset"> & {
  parent: PageParent;
  /** In the new look it stands over the bar (B997), so nothing is behind it. */
  isTab?: boolean;
};

export function BackPage({ parent, isTab = false, ...page }: Props) {
  const { top } = useSafeAreaInsets();
  const isNewLook = useIsNewLook();
  const behind = usePageBack(parent);
  // Over the bar the one behind is the tab before, and its name is not known.
  const back = isTab ? { ...behind, label: parent.label } : behind;
  return (
    <NewGroups isOn={isNewLook}>
      <TabPage {...page} {...(!(isTab && isNewLook) && { back })} topInset={top} />
    </NewGroups>
  );
}
