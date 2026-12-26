// Module boundary rules. Run with `pnpm boundaries`. CI fails on any error.
// Why: each module and integration is a box with one door (its index.ts).
// Inside a module: hexagonal layers (domain <- application <- adapters).
// See agent-os/standards/api/modules.md before changing a rule.

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Circular imports hide bad boundaries. Move the shared part down a level.",
      from: {},
      to: { circular: true },
    },
    {
      name: "api-module-only-through-index",
      severity: "error",
      comment: "A module may use another module only through its index.ts (or through events).",
      from: { path: "^apps/api/src/modules/([^/]+)/" },
      to: {
        path: "^apps/api/src/modules/([^/]+)/",
        pathNot: ["^apps/api/src/modules/$1/", "^apps/api/src/modules/[^/]+/index\\.ts$"],
      },
    },
    {
      name: "api-integration-only-through-index",
      severity: "error",
      comment: "Use an integration through its index.ts. Never import a vendor adapter directly.",
      from: { path: "^apps/api/src/", pathNot: "^apps/api/src/integrations/([^/]+)/" },
      to: {
        path: "^apps/api/src/integrations/[^/]+/",
        pathNot: "^apps/api/src/integrations/[^/]+/index\\.ts$",
      },
    },
    {
      name: "api-integration-only-through-index-of-another",
      severity: "error",
      comment: "An integration may use another integration only through its index.ts.",
      from: { path: "^apps/api/src/integrations/([^/]+)/" },
      to: {
        path: "^apps/api/src/integrations/([^/]+)/",
        pathNot: ["^apps/api/src/integrations/$1/", "^apps/api/src/integrations/[^/]+/index\\.ts$"],
      },
    },
    {
      name: "api-integration-knows-no-module",
      severity: "error",
      comment:
        "An integration talks to a vendor. It gets what it needs from a module through deps (app.ts wires them).",
      from: { path: "^apps/api/src/integrations/" },
      to: { path: "^apps/api/src/modules/" },
    },
    {
      name: "api-platform-stays-generic",
      severity: "error",
      comment: "platform/ is shared plumbing. It must not know about business modules.",
      from: { path: "^apps/api/src/platform/" },
      to: { path: "^apps/api/src/modules/" },
    },
    {
      name: "api-platform-knows-no-vendor",
      severity: "error",
      comment: "platform/ gets a vendor through deps, as a port. Its tests may use the fakes.",
      from: { path: "^apps/api/src/platform/", pathNot: "\\.test\\.ts$" },
      to: { path: "^apps/api/src/integrations/" },
    },
    {
      name: "app-feature-only-through-index",
      severity: "error",
      comment: "Routes and root files of an app use a feature only through its index.ts.",
      from: {
        path: "^apps/(mobile|web)/src/",
        pathNot: ["^apps/(mobile|web)/src/features/", "\\.test\\.tsx?$"],
      },
      to: {
        path: "^apps/$1/src/features/[^/]+/",
        pathNot: "^apps/$1/src/features/[^/]+/index\\.tsx?$",
      },
    },
    {
      name: "api-testing-only-in-tests",
      severity: "error",
      comment:
        "platform/testing/ makes superuser test databases. Only test files may import it, never shipped code.",
      from: { path: "^apps/api/", pathNot: ["\\.test\\.ts$", "^apps/api/src/platform/testing/"] },
      to: { path: "^apps/api/src/platform/testing/" },
    },
    {
      name: "mobile-feature-only-through-index",
      severity: "error",
      comment: "A mobile feature may use another feature only through its index.ts.",
      from: { path: "^apps/mobile/src/features/([^/]+)/" },
      to: {
        path: "^apps/mobile/src/features/([^/]+)/",
        pathNot: ["^apps/mobile/src/features/$1/", "^apps/mobile/src/features/[^/]+/index\\.tsx?$"],
      },
    },
    {
      name: "web-feature-only-through-index",
      severity: "error",
      comment: "A web feature may use another feature only through its index.ts (ADR 0016).",
      from: { path: "^apps/web/src/features/([^/]+)/" },
      to: {
        path: "^apps/web/src/features/([^/]+)/",
        pathNot: ["^apps/web/src/features/$1/", "^apps/web/src/features/[^/]+/index\\.tsx?$"],
      },
    },
    {
      name: "web-no-react-native",
      severity: "error",
      comment:
        "The owner web is plain React (ADR 0016): no React Native or Expo, and of @jovi/ui only the web door @jovi/ui/web (ADR 0022).",
      from: { path: "^apps/web/" },
      to: {
        path: [
          "node_modules/(react-native[^/]*|@react-native/[^/]+|expo[^/]*|@expo/[^/]+)/",
          "^packages/ui/(?!src/web/)",
        ],
      },
    },
    {
      name: "ui-web-door-no-native",
      severity: "error",
      comment:
        "@jovi/ui/web (packages/ui/src/web) is for the browser: no React Native, Expo or the phone components. It may use the shared icon name map (src/icons, plain TypeScript).",
      from: { path: "^packages/ui/src/web/" },
      to: {
        path: [
          "node_modules/(react-native[^/]*|@react-native/[^/]+|expo[^/]*|@expo/[^/]+)/",
          "^packages/ui/src/(?!web/|icons/)",
        ],
      },
    },
    {
      name: "ui-icon-names-plain",
      severity: "error",
      comment:
        "packages/ui/src/icons is the icon name map both UI doors share: plain TypeScript, no React Native, Lucide or other ui folders.",
      from: { path: "^packages/ui/src/icons/", pathNot: "\\.test\\.ts$" },
      to: {
        path: [
          "node_modules/(react-native[^/]*|@react-native/[^/]+|expo[^/]*|@expo/[^/]+|lucide-[^/]+)/",
          "^packages/ui/src/(?!icons/)",
        ],
      },
    },
    {
      name: "hex-domain-is-pure",
      severity: "error",
      comment:
        "domain/ holds pure business rules. It imports only other domain files and @jovi/shared. No I/O, no framework.",
      from: { path: "^apps/api/src/modules/([^/]+)/domain/", pathNot: "\\.test\\.ts$" },
      to: {
        pathNot: [
          "^apps/api/src/modules/$1/domain/",
          "^packages/shared/",
          "node_modules/(zod|@jovi/shared)/",
        ],
      },
    },
    {
      name: "hex-application-does-not-touch-adapters",
      severity: "error",
      comment:
        "application/ (use cases + ports) depends on domain/ and ports only. Adapters plug in from outside.",
      from: { path: "^apps/api/src/modules/([^/]+)/application/" },
      to: {
        path: [
          "^apps/api/src/modules/$1/adapters/",
          "^apps/api/src/integrations/",
          "node_modules/(hono|@hono|@supabase|postgres|pg|twilio|stripe)/",
        ],
      },
    },
    {
      name: "hex-adapters-do-not-cross",
      severity: "error",
      comment: "An adapter (http, db) talks to the application layer, not to another adapter.",
      from: { path: "^apps/api/src/modules/([^/]+)/adapters/([^/]+)/" },
      to: {
        path: "^apps/api/src/modules/$1/adapters/",
        pathNot: "^apps/api/src/modules/$1/adapters/$2/",
      },
    },
    {
      name: "api-vendor-sdk-only-in-integrations",
      severity: "error",
      comment: "Vendor SDKs live behind a port in apps/api/src/integrations/, each with a fake.",
      from: { path: "^apps/api/src/", pathNot: "^apps/api/src/integrations/" },
      to: {
        path: "node_modules/(twilio|stripe|@sentry|expo-server-sdk|@googlemaps|@anthropic-ai)/",
      },
    },
    {
      name: "packages-do-not-import-apps",
      severity: "error",
      comment: "Shared packages must not depend on apps.",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    {
      name: "tokens-stand-alone",
      severity: "error",
      comment:
        "@jovi/tokens is pure design data at the bottom: no other workspace package, no React or React Native, no Node API outside its writer and tests.",
      from: { path: "^packages/tokens/src/", pathNot: "\\.test\\.ts$" },
      to: {
        path: [
          "^(apps|packages)/",
          "^@jovi/",
          "^(react|react-dom|react-native)(/|$)",
          "node_modules/(react|react-native|react-dom|@jovi/[^/]+)/",
        ],
        pathNot: "^packages/tokens/",
      },
    },
    {
      name: "tokens-node-only-in-writer",
      severity: "error",
      comment: "Node built-ins in @jovi/tokens only in the writer (scripts/) and tests.",
      from: { path: "^packages/tokens/src/", pathNot: "\\.test\\.ts$" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "no-app-to-app",
      severity: "error",
      comment: "Apps share code only through packages/.",
      from: { path: "^apps/([^/]+)/" },
      to: { path: "^apps/", pathNot: "^apps/$1/" },
    },
    {
      name: "no-dev-deps-in-prod-code",
      severity: "error",
      comment:
        "Shipped code may use dependencies and peers, not devDependencies. Stories are dev only.",
      from: { path: "^(apps|packages)/[^/]+/src/", pathNot: "\\.(test|stories)\\.tsx?$" },
      to: {
        dependencyTypes: ["npm-dev"],
        dependencyTypesNot: ["npm-peer"],
        pathNot: "node_modules/@types/",
      },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    // Anchored: a bare "dist" would also hide every npm package (their code lives in dist/).
    exclude: {
      path: [
        "^(apps|packages)/[^/]+/(dist|coverage|\\.expo|storybook-static|test-results|playwright-report)/",
      ],
    },
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
    },
    tsConfig: { fileName: "tsconfig.base.json" },
  },
};
