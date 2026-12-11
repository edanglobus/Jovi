# API Modules

- Layout of a module:

  ```
  modules/jobs/
    index.ts            public door: service factory, types, event names
    jobs.service.ts     use cases (createJob, closeJob)
    jobs.rules.ts       pure business rules
    jobs.repo.ts        DB access for this module's schema only
    jobs.routes.ts      HTTP routes, mounted under /v1
    *.test.ts           next to the code they test
  ```
- Use the `new-api-module` skill to scaffold one
- A module never reads another module's tables. Ask its `index.ts`, or listen to its events
- Routes are thin: parse with zod, check permission, call the service, map the result
