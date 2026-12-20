// Sign-in logic both apps use (ADR 0016). Vendor free: each app has its own Supabase adapter.
export {
  type AuthClient,
  type AuthSession,
  unconfiguredAuthClient,
  type VerifyOptions,
} from "./auth-client";
export {
  businessesFromToken,
  businessesTruncatedFromToken,
  canUseOwnerWeb,
  isReadableToken,
} from "./claims";
export {
  type AskCodeResult,
  askPasswordReset,
  askSignUpCode,
  checkSignUpForm,
  type FinishResult,
  finishPasswordReset,
  finishSignUp,
  type LogInInput,
  type LogInResult,
  logIn,
  passwordProblem,
  type SessionAdopter,
  type SignUpDetails,
  type SignUpFieldProblem,
  type SignUpForm,
  type SignUpProblems,
  signUpDetails,
} from "./email-login";
export {
  codeDigits,
  formatUsPhone,
  type RequestCodeResult,
  requestCode,
  resendText,
  type SubmitCodeResult,
  secondsUntilResend,
  submitCode,
  type TypeCodeResult,
  toUsPhone,
  typeCode,
  type WelcomeWay,
  welcomeWays,
} from "./login";
export {
  createSessionStore,
  type SessionState,
  type SessionStore,
  type ShellScreen,
  screenFor,
} from "./session";
