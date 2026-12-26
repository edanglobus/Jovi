// The join link an owner sends a tech. The API builds the https one that is sent (B477): it opens
// the join page, as chat and mail apps may not make a custom scheme tappable. The page opens the
// phone app with the app one. The phone reads both.
// The token sits after `#`, so it is never in a path or query that servers log (B130, #351).

/** The join page on the web address. */
export const JOIN_PATH = "/join";

const APP_PREFIX = "jovi://join#t=";

/** `jovi://join#t=<token>`, the token URL-encoded: opens the phone app. */
export const inviteLink = (token: string): string => `${APP_PREFIX}${encodeURIComponent(token)}`;

/** `<web address>/join#t=<token>`: the link that is sent. `webAddress` comes from config. */
export const inviteWebLink = (webAddress: string, token: string): string =>
  `${webAddress.replace(/\/+$/, "")}${JOIN_PATH}#t=${encodeURIComponent(token)}`;

// Any https host: the token goes to our API only, whatever page the link names.
const joinLink = /^(?:jovi:\/\/join|https:\/\/[^/?#\s]+\/join)#t=([^&]+)$/;

// Only what a token is made of, so a full stop after the link is not part of it.
const linkInText = /(?:jovi:\/\/join|https:\/\/[^/?#\s]+\/join)#t=[\w%-]+/;

/** The token of the join link in a pasted text (the link, or the whole message), or null. */
export const inviteTokenIn = (text: string): string | null => {
  const link = linkInText.exec(text)?.[0];
  return link === undefined ? null : inviteTokenFrom(link);
};

/** The token of a join link (either form), or null for any other URL. */
export const inviteTokenFrom = (url: string): string | null => {
  const raw = joinLink.exec(url)?.[1];
  if (raw === undefined) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return null;
  }
};
