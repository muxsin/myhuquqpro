---
id: 009
title: Build the staged course and verifiable certificates
status: idea
depends: [007]
created: 2026-12-02
updated: 2026-12-02
---

# 009 · Course and certificates

## 1. Goal

For each of the 12 topics: lecture, read step, 15-question stage 2 (pass 80%), 20-question 12-minute stage 3 (pass 90%), order enforced by the server, and a server-issued certificate with a public code, PNG/PDF download, a verify page and re-download from the profile.

## 2. Spec and decisions

- spec/04 rules: stage 2 = 15 questions, practice mode, no timer, pass `percent >= 80` (12/15); stage 3 = 20 questions, exam mode, 12 min, pass `percent >= 90` (18/20); best scores only; unlimited retakes; same rewards as every test.
- spec/04 rebuild notes: server-enforced order; stage 3 deadline on the attempt; retry keeps course context; lecture heading split from body; certificate re-downloadable and verifiable; holder name from the profile.
- Q9: certificates only for course stage 3 >= 90%, issued by the server, verifiable by code. No certificate for practice, demo, exam or duel.
- Q6: lectures are public; read step, stage attempts and certificates need sign-in.
- database.md: `lectures`, `course_progress`, `certificates` (`public_code` `MHP-XXXX-XXXX`, `attempt_id` unique). api.md "Course".

## 3. Approach

`modules/course` exports `courseS2Policy` and `courseS3Policy` for the 007 engine. Gate: s2 needs `read_at`, s3 needs `s2_best >= 80`, else 403 `STAGE_LOCKED`. Pool: topic's `practice` + `cert_y1` questions, unseen-first (engine helper). The `onFinish` hook, inside the finish transaction, sets `s2_best/s3_best = greatest(old, percent)`, first `*_passed_at`, and on s3 >= 90 inserts one certificate per user and topic with `holder_name` copied from `users.name`. Code: 8 chars from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` via `crypto.randomInt`, retried on unique conflict. The certificate is drawn from one SVG template in the front (1200 x 850): PNG via canvas at 2x, PDF via lazy-loaded `jspdf` (A4 landscape).
Alternatives: server PNG/PDF with resvg/pdfkit (native deps and fonts on the VPS for a rare action); client-made codes (not verifiable).

## 4. Steps

- [ ] migration: unique `certificates (user_id, topic_id)`; index `course_progress (user_id)`
- [ ] `backend/src/modules/course/course.repository.ts` + `course.service.ts`: progress list, workspace (lecture rows by position, stages, best scores), mark read (idempotent)
- [ ] `backend/src/modules/course/course.policies.ts`: s2/s3 gate, select 15/20, s3 deadline 12 min; registered in `backend/src/app.ts`
- [ ] `backend/src/modules/course/certificates.{service,repository}.ts` + `certificate-code.ts`: issue in the finish transaction, read by code, list mine
- [ ] routes + schema: `GET /course`, `GET /course/:topicId`, `POST /course/:topicId/read`, `GET /certificates/:code` (public, 30/min per IP), `GET /me/certificates`; topic id and code validated by Zod (`^MHP-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$`, upper-cased first)
- [ ] backend tests `course.test.ts`, `certificates.test.ts`
- [ ] front `entities/lecture` (model, api, `LectureBody` at reading width 720), `entities/course-progress` (model, api, `StagePill`), `entities/certificate` (model, api, `lib/certificate-svg.ts`, `CertificateSheet`)
- [ ] front features: `mark-lecture-read`, `start-course-stage` (POST `/attempts` with `course_s2` / `course_s3` + `topicId`), `download-certificate` (PNG, PDF)
- [ ] front widgets: `course-stages` (three stage cards with lock reasons), `certificate-list` (profile)
- [ ] front views: `views/course-list` (`/kurs`, 12 cards, pill "Sertifikat olingan" or "Oraliq: X% · Yakuniy: Y%"), `views/course-workspace` (`/kurs/[topic]`), `views/certificate-verify` (`/sertifikat/[code]`, SSR, noindex); result view shows stage toasts and the certificate block on s3 >= 90; profile shows `certificate-list`
- [ ] e2e `front/e2e/course.spec.ts`: read → s2 pass → s3 pass → download PNG → open verify page
- [ ] docs: api.md, database.md, spec/04 link, codebase map

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/core/db/schema/activity.ts` + migration | backend core | certificate unique key |
| `backend/src/modules/course/{course.routes,course.controller,course.service,course.repository,course.schema,course.policies}.ts` | backend module | course |
| `backend/src/modules/course/{certificates.routes,certificates.service,certificates.repository,certificate-code}.ts` | backend module | certificates |
| `backend/src/modules/course/*.test.ts` | backend tests | cases below |
| `front/src/entities/{lecture,course-progress,certificate}/` | front entities | models, api, UI |
| `front/src/features/{mark-lecture-read,start-course-stage,download-certificate}/` | front features | actions |
| `front/src/widgets/{course-stages,certificate-list}/` | front widgets | blocks |
| `front/src/views/{course-list,course-workspace,certificate-verify}/` + `front/app/[locale]/{kurs,sertifikat}/...` | front views | screens |
| `front/e2e/course.spec.ts` | e2e | main flow |

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes
- [ ] Backend tests: success, 401/403/404/422, abuse cases
- [ ] Front: states (loading, empty, error, locked), uz/ru/en, 1440/768/390, no console errors
- [ ] `code-reviewer` SHIP · `security-reviewer` SECURE
- [ ] knowledge-base and codebase map updated
- [ ] `GET /course/:topicId` returns each lecture paragraph as heading + body (6 per topic from seed); unknown topic → 404
- [ ] Stage 2 before read → 403 `STAGE_LOCKED`; stage 3 with `s2_best = 79` → 403; guest → 401
- [ ] Stage 2: 15 items, per-answer feedback, no deadline; 12/15 (80%) passes, 11/15 (73%) does not
- [ ] Stage 3: 20 items, no feedback until finish, `deadline_at = started_at + 12 min`, late answer → 409; 18/20 (90%) issues a certificate, 17/20 (85%) does not
- [ ] A lower later score never lowers `s2_best` or `s3_best`; retry from the result keeps the course kind and topic
- [ ] Passing stage 3 twice keeps one certificate per user and topic; the code matches `MHP-XXXX-XXXX` over the 32-character alphabet
- [ ] `GET /certificates/:code` returns holder name, topic, percent, grade, issue date only (no email, no user id); unknown → 404; 31st request in a minute from one IP → 429
- [ ] Holder name equals the profile name at issue time; empty name blocks stage 3 start with a prompt to fill the profile
- [ ] PNG is 2400 x 1700; PDF is one A4 landscape page; both show the code and `myhuquqpro.uz/sertifikat/<code>`
- [ ] `/profil` lists my certificates with PNG and PDF download

## 7. Risks and notes

- docs change needed: database.md unique `certificates (user_id, topic_id)`; one certificate per topic, first pass.
- docs change needed: api.md `GET /course/:topicId` shape (lecture paragraphs, stage state, `certificateCode`), 403 `STAGE_LOCKED`, rate limit on `GET /certificates/:code`.
- Owner question: certificate wording. spec/04 calls it "Namunaviy Sertifikat" and draws a seal with the project lead name. Default: title "Sertifikat", line "MyHuquqPro.uz o'quv kursi", no seal and no signature until the owner names who signs.
- Owner question: open-answer questions in stage tests (today yes, feedback now fixed). Default: keep.
- Read step stays a button (no time or scroll check) and retakes stay unlimited, as today.
- Name changes after issue do not change the certificate; admin re-issue is a later admin action (plan 015).
- Geologica must be embedded in the SVG export (font loaded before drawing) or the PNG falls back to a system font.
