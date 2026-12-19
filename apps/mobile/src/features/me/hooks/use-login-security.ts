import { useQuery } from "@tanstack/react-query";
import { api } from "../../auth";
import { errorCodeOf, loginSecurityView, myLoginQuery } from "../login-security";

export function useLoginSecurity() {
  const query = useQuery(myLoginQuery(api));
  const errorCode = errorCodeOf(query.error);
  const view = loginSecurityView({ isPending: query.isPending, data: query.data, errorCode });
  return { view, retry: () => void query.refetch() };
}
