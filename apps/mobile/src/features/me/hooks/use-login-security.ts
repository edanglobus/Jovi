import { useQuery } from "@tanstack/react-query";
import { api, useSignedIn } from "../../auth";
import { errorCodeOf, loginSecurityView, myLoginQuery } from "../login-security";

export function useLoginSecurity() {
  const userId = useSignedIn()?.userId;
  const query = useQuery(myLoginQuery(api, userId));
  const errorCode = errorCodeOf(query.error);
  const view = loginSecurityView({ isPending: query.isPending, data: query.data, errorCode });
  return { view, retry: () => void query.refetch() };
}
