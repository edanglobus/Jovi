import { useSignedIn } from "../features/auth";
import { canFind } from "../features/search";
import { NotFoundScreen } from "../features/shell";

export default function NotFoundRoute() {
  return <NotFoundScreen mayFind={canFind(useSignedIn()?.businesses ?? {})} />;
}
