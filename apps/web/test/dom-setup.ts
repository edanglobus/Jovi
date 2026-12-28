// Pages read the config (the new look's setting), which main.tsx loads first. Here it is an empty one: every
// setting at its default. A test of a setting mocks `../../config`, or loads its own.
import { loadConfig } from "../src/config";

await loadConfig(async () => new Response("{}"));
