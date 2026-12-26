// `pnpm --filter @jovi/tokens tokens`: writes theme.css, tokens.ts, looks.css and looks.ts in src/
// from src/json/.
// Tests fail while the committed files are out of date (src/build.test.ts, src/looks.test.ts).
import { writeFileSync } from "node:fs";
import { toLooksCss, toLooksTs, toThemeCss, toTokensTs } from "../src/build";
import { readTokenFiles } from "./read-token-files";

const files = Object.values(readTokenFiles());
writeFileSync(new URL("../src/theme.css", import.meta.url), toThemeCss(files));
writeFileSync(new URL("../src/tokens.ts", import.meta.url), toTokensTs(files));
writeFileSync(new URL("../src/looks.css", import.meta.url), toLooksCss(files));
writeFileSync(new URL("../src/looks.ts", import.meta.url), toLooksTs(files));
