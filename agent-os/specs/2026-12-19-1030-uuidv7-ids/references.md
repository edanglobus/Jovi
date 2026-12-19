# References for B184

- `agent-os/product/reference/product-spec.md` 8 (data rules), `reference/infrastructure.md`
  (scale review), `agent-os/product/scale-1000.md` (B184 row)
- Contract: `packages/shared/src/contract/jobs.ts` (`createJob.id`), `identity.ts`
  (`createBusiness.id`), `contract/client.ts` (why the app passes its own random maker)
- Migrations: `20261212160000_platform_helpers.sql` (platform schema, default execute revoke),
  `20261215103200_files_attachments.sql` (phone-made id, no default)
- Phone: `apps/mobile/src/features/new-job/hooks/use-new-job.ts`,
  `apps/mobile/src/features/tech-job/save-photo.ts` and `hooks/use-save-photo.ts`
- Open PRs kept clear of: #403 (`files.attachments`), #475 (`identity.erased_members`)
- RFC 9562 section 5.7 (UUIDv7 layout)
