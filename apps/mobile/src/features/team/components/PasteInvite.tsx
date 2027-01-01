// Join a team: the link, or the whole message, pasted. For a phone that can't open the link itself,
// like Expo Go (words from design/v4/tech-accounts/web-create-account.png).
import { inviteTokenIn } from "@jovi/shared";
import { FieldCard, Input } from "@jovi/ui";
import { useState } from "react";
import { t } from "../../../i18n";
import { backOr, EditPage } from "../../shell";

export function PasteInvite({ onToken }: { onToken: (token: string) => void }) {
  const [text, setText] = useState("");
  const [isWrong, setIsWrong] = useState(false);
  const open = () => {
    const token = inviteTokenIn(text);
    if (token === null) setIsWrong(true);
    else onToken(token);
  };
  return (
    <EditPage
      back={{ label: t("team.paste.back"), onPress: () => backOr("/") }}
      title={t("team.paste.title")}
      why={t("team.paste.why")}
      save={{
        label: t("team.paste.open"),
        isSaving: false,
        disabled: text.trim() === "",
        onPress: open,
      }}
    >
      <FieldCard>
        <Input
          label={t("team.paste.link")}
          value={text}
          onChangeText={(next) => {
            setText(next);
            setIsWrong(false);
          }}
          error={isWrong ? t("team.paste.wrong") : undefined}
          ltr
          autoFocus
          autoCapitalize="none"
          autoCorrect={false}
        />
      </FieldCard>
    </EditPage>
  );
}
