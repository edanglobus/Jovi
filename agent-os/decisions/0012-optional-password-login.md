# 0012 Optional password login next to the SMS code

Status: accepted (the hash choice); how the API makes the session is pending B43
Date: 2026-12-13

## Context

V0 planned phone + SMS code only. Edan asked for login by email or username + password too
(login design, issue #26). Passwords bring guessing and lockout risks that SMS alone did not.

## Decision (Edan)

- SMS code stays the main way in. A password is optional, added after the first SMS login
- Login by email (verified) or username + password, with one neutral error message
- Lockout: 5 wrong tries per typed name per 15 minutes, plus per-IP and SMS limits
- Accepted trade-offs for the one-business pilot: anyone can pause password login for a known
  name (the owner logs in by SMS), and an attacker who also burns SMS codes can keep someone out
  for up to an hour, and the 500-a-day SMS cap can stop all SMS login for a day. Edan
  re-confirms them before a second business joins (roadmap V1)
- Supabase holds no password: the API keeps its own Argon2 hash and does every password check
  and lockout. Supabase's lockout hook needs the Teams plan, so we stay on Pro (Edan,
  2026-12-13). How the API then makes a Supabase session is proven by a spike before B37
  (B43), which records it in its own ADR. If no safe way exists, B37 and B39 wait and Edan
  chooses again (Teams plan hook, or no password login in V0); SMS login is not affected

Details and acceptance lines: `specs/2026-12-13-0840-login/`.

## Consequences

More auth code to build and test (B37, B39, B42, B44). The pilot gets a familiar password login
without giving up SMS as the safe fallback.
