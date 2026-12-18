// `pnpm -s local:token [owner|tech]`: prints a real access token for a demo person on the LOCAL
// Supabase, for curl, the API docs page or scripts. Run `pnpm local:seed` first.
//   TOKEN=$(pnpm -s local:token owner)
//   curl -H "authorization: Bearer $TOKEN" localhost:8080/v1/job-types?businessId=<demo id>
// The token lasts an hour. Only the token goes to stdout; messages go to stderr.
import { logIn } from "./local-auth";
import { checkLocalSupabase, demo, demoPerson } from "./seed-local-plan";

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL ?? "";
  const key =
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
  const problem = checkLocalSupabase({ supabaseUrl, key });
  if (problem) throw new Error(problem);
  const person = demoPerson(process.argv[2]);
  if (!person) throw new Error("Say who: owner or tech");
  const session = await logIn(supabaseUrl, key as string, demo[person].phone);
  process.stdout.write(`${session.accessToken}\n`);
  console.warn(
    `Token for the demo ${person} (${demo[person].phone}), business ${demo.business.id}`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
