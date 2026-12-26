// What a connected app's adapter throws when it is the account, not the network. Integrations know no
// module and modules no integration, so both read these here. Anything else thrown (a time-out, a 500)
// means "try again" and never breaks a connection. Spec: agent-os/specs/2026-12-26-2100-integration-base

/** The app refused this sign in or key while connecting. */
export class ConnectRefused extends Error {
  override name = "ConnectRefused";
}

/** The app says our access is over: taken away, expired for good, or the account is closed. */
export class AccessGone extends Error {
  override name = "AccessGone";
}
