// Auth feature: owner web log in by phone code, the tab's session and the root guard.
export { AuthGate, LOG_IN_PATH } from "./components/AuthGate";
export { LogInPage, UsePhoneAppPage } from "./pages/auth-pages";
export { getWebAuth, logOut, pageFor, type WebPage } from "./web-auth";
