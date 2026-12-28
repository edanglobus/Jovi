import { AppearanceScreen } from "../features/appearance";
import { backOr } from "../features/shell";

export default function Appearance() {
  return <AppearanceScreen onBack={() => backOr("/me")} />;
}
