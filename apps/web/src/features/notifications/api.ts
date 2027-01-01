// The notifications feature's API calls through the web's typed client. A failure throws its code.
import {
  getExport,
  jobsWithoutTech,
  listNotifications,
  noTechAsk,
  readNotification,
  searchJobsTable,
  valueOrThrow,
} from "@jovi/shared";
import { getApi } from "../../api";

/** The first page of the person's notifications, newest first, across their businesses. */
export const readNotifications = async () =>
  valueOrThrow(await getApi().call(listNotifications, { query: {} }));

/** An export and, when ready, its short-lived link. The link is used at once, never kept. */
export const readExport = async (exportId: string, businessId: string) =>
  valueOrThrow(await getApi().call(getExport, { params: { exportId }, query: { businessId } }));

export const markRead = async (notificationId: string) =>
  valueOrThrow(await getApi().call(readNotification, { params: { notificationId } }));

/** The jobs of a business nobody has now: a notice says what happened, not how the job is. */
export const readJobsWithoutTech = async (businessId: string) =>
  jobsWithoutTech(
    valueOrThrow(await getApi().call(searchJobsTable, { body: noTechAsk(businessId) })),
  );
