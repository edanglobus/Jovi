// The admin door (B680, ADR 0025). Every route under /v1/admin also passes the door in the API:
// an admin's row, and a 2-step code at most 12 hours old. Spec: agent-os/specs/2026-12-26-2140-admin-door
import { z } from "zod";
import { defineRoute } from "./route";

export const getAdminDoor = defineRoute({
  id: "getAdminDoor",
  method: "get",
  path: "/v1/admin/door",
  tag: "identity",
  summary:
    "Whether the caller may open the admin page now, and until when their 2-step code is good",
  access: "signed_in",
  noBusinessCheck: "An admin is not a member of the businesses. The admin door checks the caller",
  response: {
    status: 200,
    schema: z.object({
      codeUntil: z.iso.datetime().describe("After this time a new 2-step code is needed"),
    }),
  },
  errors: [
    {
      status: 403,
      code: "second_step_needed",
      when: "The caller is an admin with no 2-step code in this session, or one over 12 hours old",
    },
    { status: 404, code: "not_found", when: "The caller is not an admin" },
  ],
});
