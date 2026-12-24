// The search field of Jobs and Customers (design/v4/calendar-customers/phone-jobs.png): no label above.
import { Input } from "@jovi/ui";
import { t } from "../../../i18n";

/** Same top as the API's q (jobFiltersSchema): over 100 characters is refused. */
const MAX_SEARCH = 100;

export function SearchBox({
  value,
  onChange,
}: {
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <Input
      label={t("search.placeholder")}
      hideLabel
      icon="search"
      placeholder={t("search.placeholder")}
      value={value}
      onChangeText={onChange}
      maxLength={MAX_SEARCH}
      autoCorrect={false}
      returnKeyType="search"
    />
  );
}
