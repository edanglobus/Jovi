// Conventional Commits. Scopes match the repo areas, see agent-os/standards/git/branches-and-commits.md.
export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "scope-enum": [
      2,
      "always",
      [
        "api",
        "mobile",
        "shared",
        "ui",
        "db",
        "ci",
        "docker",
        "infra",
        "design",
        "agents",
        "docs",
        "deps",
        "deps-dev",
        "identity",
        "customers",
        "jobs",
        "dispatch",
        "ledger",
        "messaging",
        "analytics",
      ],
    ],
    "subject-case": [2, "always", "lower-case"],
    "header-max-length": [2, "always", 72],
  },
};
