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
  tokenEndsAt,
  tokenMadeAt,
} from "./claims";
export {
  createDeleteAccountSteps,
  type DeleteAccountMessage,
  type DeleteAccountState,
  type DeleteAccountSteps,
  isDeleteWord,
  mayHaveWorked,
} from "./delete-account-steps";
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
  usPhoneText,
  type WelcomeWay,
  welcomeWays,
} from "./login";
export { createMyDataSteps, type MyDataState, type MyDataSteps } from "./my-data-steps";
export {
  createSessionStore,
  onPersonLeaves,
  type SessionState,
  type SessionStore,
} from "./session";
