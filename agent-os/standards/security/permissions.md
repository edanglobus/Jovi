# Permissions

- Check actions, never roles: `can(user, "job.close", job)`, not `user.role === "owner"`
- Roles are lists of actions, stored per business. The matrix lives in the source spec 8.6
- Three layers: UI hides (comfort only), API middleware blocks (deny by default), RLS is the net
- Techs see customer phone and address only on their active job, and 24h after close
- Every permission rule has a test, including "tech A can't see tech B" and "business A can't see B"
