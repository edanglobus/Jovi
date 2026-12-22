// The shell's reads (B344): the caller's businesses for the business card, and their login for
// the user footer. A failure throws its error code.
import { getMyLogin, listMyBusinesses, valueOrThrow } from "@jovi/shared";
import { getApi } from "../../api";

export const readMyBusinesses = async () => valueOrThrow(await getApi().call(listMyBusinesses, {}));

export const readMyLogin = async () => valueOrThrow(await getApi().call(getMyLogin, {}));
