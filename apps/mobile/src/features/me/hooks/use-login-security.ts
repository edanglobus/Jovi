import { useQuery } from "@tanstack/react-query";
import { ApiFailure, api } from "../../auth";
import { loginSecurityView, myLoginQuery } from "../login-security";

export function useLoginSecurity() {
  const query = useQuery(myLoginQuery(api));
  const errorCode = query.error instanceof ApiFailure ? query.error.code : null;
  const view = loginSecurityView({ isPending: query.isPending, data: query.data, errorCode });
  return { view, retry: () => void query.refetch() };
}
