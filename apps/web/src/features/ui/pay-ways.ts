// The ways to pay as buttons, in the phone's order (B957): closing a job, Mark paid and an invoice ask the same.
import { PAY_WAYS } from "@jovi/shared";
import { t } from "../../i18n";

export const payWays = () => PAY_WAYS.map((id) => ({ id, label: t(`jobs.payment.${id}`) }));
