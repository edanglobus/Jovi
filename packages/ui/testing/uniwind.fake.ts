// Uniwind in unit tests: its web build needs a real browser. Keeps what the colors were set to.
export const setVariables: Record<string, Record<string, string>> = {};

export const Uniwind = {
  updateCSSVariables(theme: string, variables: Record<string, string>) {
    setVariables[theme] = variables;
  },
};
