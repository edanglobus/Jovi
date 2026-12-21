// The notifications feature's API calls through the web's typed client. A failure throws its code.
import { getExport, listNotifications, readNotification, valueOrThrow } from "@jovi/shared";
import { getApi } from "../../api";

/** The first page of the person's notifications, newest first, across their businesses. */
export const readNotifications = async () =>
  valueOrThrow(await getApi().call(listNotifications, { query: {} }));

/** An export and, when ready, its short-lived link. The link is used at once, never kept. */
export const readExport = async (exportId: string, businessId: string) =>
  valueOrThrow(await getApi().call(getExport, { params: { exportId }, query: { businessId } }));

export const markRead = async (notificationId: string) =>
  valueOrThrow(await getApi().call(readNotification, { params: { notificationId } }));
