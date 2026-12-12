# Mobile Features

- `src/app/` holds routes only. A route file imports a screen from a feature and renders it
- `src/features/<feature>/` holds screens, hooks and API calls. `index.ts` is its door
- Server data through TanStack Query hooks (`useJob(id)`), never fetch in a component
- No business rules in the app. The API decides; the app shows
- Every screen handles loading, empty, error and offline states
- Same 4 tabs for owner and tech: Today, Jobs, Money, Me
