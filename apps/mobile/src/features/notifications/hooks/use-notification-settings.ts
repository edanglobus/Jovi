// One business's notification switches (F17, B74). A change shows at once and goes back when
// the save fails.
import {
  isRefused,
  listNotificationSettings,
  type NotificationSetting,
  type NotificationSwitch,
  orRefused,
  type Refused,
  setNotificationSetting,
} from "@jovi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiFailure, api, valueOrThrow } from "../../auth";
import { applyChange, changeAction, settingsRequest, settingsState } from "../settings";

const keyOf = (businessId: string) => ["notificationSettings", businessId] as const;

export function useNotificationSettings(businessId: string) {
  const client = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const query = useQuery({
    queryKey: keyOf(businessId),
    queryFn: () =>
      orRefused(
        async () =>
          valueOrThrow(await api.call(listNotificationSettings, settingsRequest(businessId)))
            .settings,
      ),
  });
  const refused = isRefused(query.data) ? query.data.refused : null;
  const held = isRefused(query.data) ? undefined : query.data;
  const errorCode = query.error instanceof ApiFailure ? query.error.code : refused;
  const view = settingsState({ isPending: query.isPending, hasData: !!held, errorCode });

  async function change(category: NotificationSwitch, enabled: boolean) {
    const before = held;
    const action = before ? changeAction(before, businessId, category, enabled) : null;
    if (!before || !action) return;
    setMessage(null);
    const show = (settings: NotificationSetting[]) =>
      client.setQueryData(keyOf(businessId), settings);
    show(applyChange(before, category, enabled));
    const { category: path, body } = action.request;
    const result = await api.call(setNotificationSetting, { params: { category: path }, body });
    // Read the list again: another switch may have changed while this one was saving.
    const shown = client.getQueryData<NotificationSetting[] | Refused>(keyOf(businessId)) ?? before;
    // Refused meanwhile: the switches must not come back (B584).
    if (isRefused(shown)) return;
    const outcome = action.answer(result, shown);
    show(outcome.settings);
    setMessage(outcome.message);
  }

  return { query, view, settings: held ?? [], message, change };
}
