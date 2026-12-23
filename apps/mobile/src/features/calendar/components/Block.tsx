// One job block: job type, then the address the caller may see, colored by status (design Day by technician).
import type { CalendarJob } from "@jovi/shared";
import { radius, space, textStyles } from "@jovi/ui";
import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import { statusLook } from "../calendar";
import { looks } from "./looks";

export function Block({
  job,
  style,
  showText = true,
}: {
  job: CalendarJob;
  style: ViewStyle;
  showText?: boolean;
}) {
  const look = looks[statusLook(job.status)];
  return (
    <View
      accessible
      accessibilityLabel={job.address ? `${job.jobType.name}, ${job.address}` : job.jobType.name}
      style={[
        styles.block,
        {
          backgroundColor: look.fill,
          borderColor: look.edge,
          borderStyle: look.dashed ? "dashed" : "solid",
        },
        look.dashed ? styles.dashed : styles.edge,
        style,
      ]}
    >
      {showText ? (
        <>
          <Text numberOfLines={1} style={[styles.title, { color: look.ink }]}>
            {job.jobType.name}
          </Text>
          {job.address ? (
            <Text numberOfLines={1} style={[styles.detail, { color: look.ink }]}>
              {job.address}
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    position: "absolute",
    overflow: "hidden",
    borderRadius: radius.sm,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  edge: { borderStartWidth: 4 },
  dashed: { borderWidth: 1, borderStartWidth: 4 },
  title: { ...textStyles.subhead },
  detail: { ...textStyles.footnote, opacity: 0.8 },
});
