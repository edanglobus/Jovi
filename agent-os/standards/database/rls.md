# Row Level Security

- RLS on every table, no exceptions. Policy: `business_id = (auth.jwt() ->> 'business_id')::uuid`
- Techs see only their own jobs and balances. Write the policy and a test that proves it
- The API uses a limited DB role, not the service role key
- Service role only in named background jobs. Never in the app
- Every RLS or permission change needs the `security-reviewer` agent and the owner's review
