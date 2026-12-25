-- "Other" asks what the job is (B622): the packs have the field now, and so do the businesses made
-- before. Only a pack's own "Other" with no fields yet; archived rows keep what their jobs had.
-- Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes
update jobs.job_types
set fields = '[{"key": "what", "label": "What is the job?", "type": "text", "required": true}]'
where key = 'other' and trade_pack is not null and deleted_at is null and fields = '[]';
