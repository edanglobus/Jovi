// A tech's next job on Today, or its shape while their day is on its way (B821).
import { GroupCard, LoadingRows } from "@jovi/ui";
import type { ComponentProps } from "react";
import { View } from "react-native";
import { t } from "../../../i18n";
import { NextJob, type useTechDay } from "../../tech-job";

type Props = {
  tech: ReturnType<typeof useTechDay>;
  onDoNow: ComponentProps<typeof NextJob>["onDoNow"];
};

export function TodayNextJob({ tech, onDoNow }: Props) {
  if (tech.day || tech.problem) return <NextJob {...tech} onDoNow={onDoNow} />;
  return (
    <View accessible aria-busy aria-label={t("techToday.loading")}>
      <GroupCard title={t("techToday.nextJob")}>
        <LoadingRows />
      </GroupCard>
    </View>
  );
}
