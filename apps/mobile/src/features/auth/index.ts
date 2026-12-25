// Door of the auth feature: sign-in screens, the session, and the API client (it carries the
// session's token and signs out on 401, so it lives with the session), how a failed call
// becomes a throw for TanStack Query, and whether the last call found no network.
export { ApiFailure, isOffline, valueOrThrow } from "./api-error";
export {
  api,
  hasSavedSession,
  onBeforeSignOut,
  onSignOut,
  refreshSession,
  sessionStore,
} from "./app-auth";
export { PasswordField } from "./components/form-parts";
export { type DeviceStorage, deviceStorage } from "./device-storage";
export { signOut, useOffline, useShellScreen, useSignedIn } from "./hooks/use-session";
export { CreateAccountScreen } from "./screens/CreateAccountScreen";
export { EmailCodeScreen } from "./screens/EmailCodeScreen";
export { ForgotPasswordScreen } from "./screens/ForgotPasswordScreen";
export { LogInScreen } from "./screens/LogInScreen";
export { NewPasswordScreen } from "./screens/NewPasswordScreen";
export { PhoneNumberScreen } from "./screens/PhoneNumberScreen";
export { SmsCodeScreen } from "./screens/SmsCodeScreen";
export { WelcomeScreen } from "./screens/WelcomeScreen";
