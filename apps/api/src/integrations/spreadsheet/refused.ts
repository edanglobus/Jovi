// Ends the reading of a file from any depth, with the reason the person sees.
import type { ReadProblem } from "./port";

export class Refused extends Error {
  constructor(readonly problem: ReadProblem) {
    super(`file refused: ${problem}`);
  }
}
