// `pnpm --filter @jovi/tokens tokens`: writes src/theme.css and src/tokens.ts from src/json/.
// Tests fail while the committed files are out of date (src/build.test.ts).
import { writeFileSync } from "node:fs";
import { toThemeCss, toTokensTs } from "../src/build";
import { readTokenFiles } from "./read-token-files";

const files = Object.values(readTokenFiles());
writeFileSync(new URL("../src/theme.css", import.meta.url), toThemeCss(files));
writeFileSync(new URL("../src/tokens.ts", import.meta.url), toTokensTs(files));
