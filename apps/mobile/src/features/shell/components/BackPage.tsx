// The frame of a page under a tab (B820): one way back that names the page behind it, and a large title.
import { NewGroups, TabPage, type TabPageProps } from "@jovi/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsNewLook } from "../../appearance";
import { type PageParent, usePageBack } from "../hooks/use-page-back";

type Props = Omit<TabPageProps, "back" | "topInset"> & { parent: PageParent };

export function BackPage({ parent, ...page }: Props) {
  const { top } = useSafeAreaInsets();
  return (
    <NewGroups isOn={useIsNewLook()}>
      <TabPage {...page} back={usePageBack(parent)} topInset={top} />
    </NewGroups>
  );
}
