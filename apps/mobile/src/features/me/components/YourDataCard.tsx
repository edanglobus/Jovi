// "Your data" under the login rows (B324): download, delete.
import { FormNote, GroupCard, ListRow, PageSection, TextLink } from "@jovi/ui";
import { StyleSheet } from "react-native";
import { t } from "../../../i18n";
import { useMyData } from "../hooks/use-my-data";
import { yourDataRows } from "../my-data";

export function YourDataCard({ onDelete }: { onDelete: () => void }) {
  const { view, download, tryAgain } = useMyData();
  const press = { download: () => void download(), delete: onDelete };
  return (
    <PageSection title={t("me.data.title")}>
      <GroupCard>
        {yourDataRows().map(({ key, label, hint }) => (
          <ListRow
            key={key}
            title={label}
            line={hint}
            disabled={key === "download" && view.state === "busy"}
            onPress={press[key]}
          />
        ))}
      </GroupCard>
      {view.lines.map((line) => (
        <FormNote key={line} announce tone={view.tryAgain ? "error" : "neutral"}>
          {line}
        </FormNote>
      ))}
      {view.tryAgain ? (
        <TextLink style={styles.tryAgain} onPress={() => void tryAgain()}>
          {view.tryAgain}
        </TextLink>
      ) : null}
    </PageSection>
  );
}

const styles = StyleSheet.create({ tryAgain: { alignSelf: "flex-start" } });
