# HTTP Contract

- All routes under `/v1`. Breaking changes need `/v2`, old app versions must keep working
- Request and response schemas are zod, defined in `packages/shared`, used by app and API
- Validate every input at the edge. Inside the API, trust the parsed type
- Every route declares the permission it needs. No permission = 403 (deny by default)
- Return ids and ISO UTC times. Money as cents
