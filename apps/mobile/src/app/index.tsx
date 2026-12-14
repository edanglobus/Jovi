import { Redirect } from "expo-router";
import { useShellScreen } from "../features/auth";

export default function Index() {
  return <Redirect href={useShellScreen() === "tabs" ? "/today" : "/welcome"} />;
}
