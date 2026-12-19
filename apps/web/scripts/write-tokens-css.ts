// `pnpm --filter @jovi/web tokens`: writes the shared tokens to src/styles/tokens.css.
// A test fails when the committed file is out of date (src/styles/css-variables.test.ts).
import { writeFileSync } from "node:fs";
import { colors, radius, space, textStyles, typography } from "@jovi/shared";
import { toCssVariables } from "../src/styles/css-variables";

const file = new URL("../src/styles/tokens.css", import.meta.url);
writeFileSync(file, toCssVariables({ colors, space, radius, textStyles, typography }));
