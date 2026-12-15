// Door of the shell feature: the four tabs, their screens before each feature lands, the
// server data provider every screen reads through, whether the app is in front, and the count
// of updates waiting on the phone for the offline bar.
export { QueryProvider } from "./components/QueryProvider";
export { useAppActive } from "./hooks/use-app-active";
export { setWaitingCount } from "./hooks/use-waiting";
export { TabScreen } from "./screens/TabScreen";
export { APP_TABS, type AppTab } from "./tabs";
