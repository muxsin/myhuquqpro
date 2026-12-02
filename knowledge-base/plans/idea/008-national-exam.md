---
id: 008
title: Add the PRO national-certificate exam simulator
status: idea
depends: [007, 010]
created: 2026-12-02
updated: 2026-12-02
---

# 008 · National exam

## 1. Goal

PRO users take a 45-question national-certificate exam with a 90-minute server deadline, no feedback until finish, and a graded result; refresh resumes it and retry gets a full 90 minutes.

## 2. Spec and decisions

- spec/03 "Modes" and "National exam variant": 32 Y-1 MCQ + 1 Y-2 set of 3 scenario MCQs (fixed order inside the set) + 10 of 20 open questions; order Y-1, Y-2, open.
- spec/03 rebuild notes: Y-1 excludes open items; deadline is `started_at + duration` with a small grace; exam retry was 45 min (bug), now 90.
- ADR 0008: answers checked and timer enforced by the server; late answers rejected. ADR 0009: PRO checked on the server for every gated resource.
- Q10: grades stay on the percent scale (>= 90 A+, >= 80 A, >= 70 B+, >= 60 B, >= 50 C+, >= 40 C, else Tayyor emas). Q2: no demo code in any message.
- Rewards, notebook and stats come from the shared engine (plan 007); the exam is not special there.
- patterns.md "Test flow": `ExamBar` sticky on top, no feedback until finish, confirm on finish with unanswered count, then `ResultSummary`.

## 3. Approach

`modules/exams` exports one `examPolicy` for the plan 007 engine: gate (signed in, `pro.service.isActive(user)`), select, mode `exam`, duration 90 min. Selection uses the engine's unseen-first helper per part: Y-1 from `questions` with `bank in ('practice','cert_y1')` and `type = 'mcq'`; Y-2 one `scenario_sets` row whose questions are `cert_y2` (unseen sets first), items ordered by id; open 10 of `cert_open`. Positions 0-31 Y-1, 32-34 Y-2, 35-44 open. Answers are saved and changeable until finish; the response carries no correctness. Front work extends the `ExamBar` and `QuestionMap` built in 007 with exam-mode behaviour.
Alternatives: a separate exam engine (duplicates scoring and rewards); client countdown as the authority (ADR 0008).

## 4. Steps

- [ ] constants: `EXAM_Y1 32`, `EXAM_Y2_SETS 1`, `EXAM_OPEN 10`, `EXAM_MINUTES 90` in `backend/src/core/config/constants.ts`
- [ ] `backend/src/modules/exams/exam.repository.ts`: id pools per part (Redis `mhp:exams:pool:<part>`, invalidated by admin question writes)
- [ ] `backend/src/modules/exams/exam.policy.ts`: gate, select, duration; registered in `backend/src/app.ts`
- [ ] engine check: exam-mode answers overwrite until finish, `answer: null` clears; response `{ saved: true }` only
- [ ] retry: `POST /attempts { kind: 'exam', retryOf }` re-checks PRO, keeps the 45 ids and order, reshuffles options, new 90-minute deadline
- [ ] backend tests `backend/src/modules/exams/exam.test.ts`
- [ ] front `entities/attempt`: `section` per item (`y1 | y2 | open`), server clock offset from `serverNow`
- [ ] front `widgets/exam-bar`: sticky bar, `mm:ss` timer badge (warning variant under 5 min), "answered / 45", `QuestionMap` (current solid, answered soft, flagged dashed, empty grey, 28 px), map in a `Sheet` below 768
- [ ] front `views/quiz`: exam mode (selection highlight only, changeable, scenario box for Y-2, text field for open), time-up: toast "Imtihon vaqti tugadi", finish, go to result
- [ ] front `features/finish-attempt`: confirm text with unanswered count; reuse in exam
- [ ] front `views/exam-intro` (`/imtihon`, ISR): format (45 savol: 32 + 3 + 10, 90 daqiqa), start; signed out → sign-in link; not PRO → `ProLock` opening `ProOffer` (plan 010); active exam → "Davom ettirish" or "Yangi boshlash" (confirm, old one expires)
- [ ] front `views/result`: label "Imtihon natijasi", section label in review rows, retry
- [ ] e2e `front/e2e/exam.spec.ts`: PRO user starts, answers, refreshes mid-exam, finishes; non-PRO sees `ProLock`
- [ ] docs: api.md, spec/03 link to this plan, codebase map

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |
| `backend/src/core/config/constants.ts` | backend core | exam constants |
| `backend/src/modules/exams/{exam.policy,exam.repository,exam.service}.ts` | backend module | selection, gate |
| `backend/src/modules/exams/exam.test.ts` | backend tests | exam cases |
| `backend/src/app.ts` | backend | register `examPolicy` |
| `front/src/entities/attempt/model/*` | front entities | section, clock offset |
| `front/src/widgets/exam-bar/ui/{ExamBar,QuestionMap,ExamTimer}.tsx` | front widgets | exam states |
| `front/src/views/exam-intro/` + `front/app/[locale]/imtihon/page.tsx` | front views | intro page |
| `front/src/views/{quiz,result}/` | front views | exam mode |
| `front/e2e/exam.spec.ts` | e2e | main flow |
| `front/src/shared/i18n/messages/{uz,ru,en}.json` | front shared | strings |

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes
- [ ] Backend tests: success, 401/403/404/422, abuse cases
- [ ] Front: states (loading, empty, error, locked), uz/ru/en, 1440/768/390, no console errors
- [ ] `code-reviewer` SHIP · `security-reviewer` SECURE
- [ ] knowledge-base and codebase map updated
- [ ] Guest → 401; signed in without PRO or with `pro_until` in the past → 403 `PRO_REQUIRED`; PRO → 201
- [ ] Exam has exactly 45 items: positions 0-31 `type = mcq` from `practice`/`cert_y1`, 32-34 one `scenario_set_id`, 35-44 `cert_open`; no duplicate question ids
- [ ] `deadline_at = started_at + 90 min`; answer at deadline + 10 s accepted, at deadline + 11 s → 409 and the attempt is finished from saved answers
- [ ] No answer, flag or resume response before finish contains correctness, keys, accepted answers or explanations
- [ ] Changing an answer twice keeps only the last; finish twice → same result, one ledger row
- [ ] 36 / 45 → 80% → A; 40 / 45 → 89% → A; 41 / 45 → 91% → A+; 17 / 45 → 38% → Tayyor emas
- [ ] Retry: same 45 ids in the same order, new option order, new 90-minute deadline; refused with 403 if PRO ended
- [ ] PRO expiring during an active exam does not block answers or finish
- [ ] Refresh mid-exam restores answers, flags, position and the remaining time within 2 s
- [ ] Timer badge turns warning at 04:59; at 00:00 the result page opens
- [ ] Front bundle and messages do not contain `HUQUQ2026`, `PRO2026` or `SERTIFIKAT` codes

## 7. Risks and notes

- docs change needed: api.md `POST /attempts` response and `GET /attempts/:id` add `serverNow`, `deadlineAt`, per-item `section`; `retryOf` in body (shared with 007).
- docs change needed: database.md has no order column for questions inside a scenario set; this plan orders by question id (`c_y2_S_N`). Add `scenario_position` if admins will edit sets (plan 015).
- Owner question: does the Y-1 pool include practice-bank MCQs (today: yes) or only the 44 `cert_y1` items? Default: keep today's pool, open items excluded.
- Leak paths to close in later plans: `/search` (016) and admin export must not expose `cert_*` banks to non-admins; the course pool (009) uses `cert_y1` by topic, as today.
- Admins pass the PRO gate (today the admin is always PRO); confirm in plan 010.
- An exam past its deadline is scored lazily on the next read or new attempt (best % updates only then); one left before its deadline by starting another attempt becomes `expired`, unscored, after the intro-page confirm.
