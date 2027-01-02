// Phone FieldGroup (design/v4/servlex-look/new-job-and-who-goes): rows to type in or to press, as one white card
// with a line between them. A list of what fits (DropList) can lie out of it, over the page.
import { Children, isValidElement, type ReactNode } from "react";
import { View, type ViewProps } from "react-native";
import type { NativeProps } from "../native-props";
import { DropList } from "./DropList";

export type FieldGroupProps = Omit<NativeProps<ViewProps>, "children"> & { children: ReactNode };

const isList = (child: ReactNode) => isValidElement(child) && child.type === DropList;

export function FieldGroup({ children, ...props }: FieldGroupProps) {
  const rows = Children.toArray(children);
  return (
    <View {...props} className="z-10 rounded-sheet bg-bg-card">
      {rows.map((row, index) =>
        isList(row) ? (
          row
        ) : (
          <View key={isValidElement(row) ? row.key : String(row)}>
            {index > 0 ? <View className="ms-12 me-4 border-t border-border-default" /> : null}
            {row}
          </View>
        ),
      )}
    </View>
  );
}
