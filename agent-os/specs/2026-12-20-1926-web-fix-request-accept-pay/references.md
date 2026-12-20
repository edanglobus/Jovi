# References for B241

- Edan's answer: issue #282 (2026-12-18)
- Design: `design/web/new-job-edit-money-fixes-erase-and-setup-web/money-fix-request-accept-and-pay.png` (Figma `222:11034`), README there
- B196 code: `apps/web/src/features/money/` (`questions.ts`, `QuestionsDrawer.tsx`, `use-questions.ts`)
- B240/B259 code: `apps/web/src/features/jobs/` (`correction.ts`, `hooks/use-correction.ts`, `api.ts`)
- The ask is answered by the correction: `supabase/migrations/20261215230500_fix_request_notices.sql` (`ledger.answer_fix_requests`, notifies the tech)
- Routes: `packages/shared/src/contract/jobs.ts` (`previewJobCorrection`, `correctJobAmount`), `ledger.ts` (`listFixRequests`, `MAX_FIX_NOTE_CHARS` 500)
