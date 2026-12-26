-- No pack question stops a job from being made (B750): the packs' vehicle and lock questions are
-- optional now, and so are those of the businesses made before. No owner could change a question yet,
-- so every one of these is the pack's own. "Other" keeps "What is the job?" required.
-- Archived rows stay as their jobs had them.
-- Spec: agent-os/specs/2026-12-26-2000-job-type-questions
update jobs.job_types t
set fields = (
  select jsonb_agg(
           case when one ->> 'key' in ('vehicle_make', 'vehicle_model', 'lock_count')
                then one || '{"required": false}'::jsonb else one end order by at)
    from jsonb_array_elements(t.fields) with ordinality f(one, at))
where t.trade_pack is not null and t.deleted_at is null
  and (t.fields @> '[{"key": "vehicle_make"}]' or t.fields @> '[{"key": "vehicle_model"}]'
       or t.fields @> '[{"key": "lock_count"}]');
