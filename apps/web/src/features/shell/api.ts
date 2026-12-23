// The shell's own read (B344): the caller's login for the user footer. A failure throws its error code.
import { getMyLogin, valueOrThrow } from "@jovi/shared";
import { getApi } from "../../api";

export const readMyLogin = async () => valueOrThrow(await getApi().call(getMyLogin, {}));
