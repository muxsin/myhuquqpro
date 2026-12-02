# 04 · Staged course (lecture -> 80% test -> 90% final -> certificate)
Per-topic 3-stage course for all 12 topics; progress lives only in the browser and reuses the quiz engine from 03.

## Screens
### Course list (`view-course`, `course-grid`)
- Banner: "Ma'ruza -> 80% Oraliq test -> 90% Yakuniy test -> Sertifikat" with short explanation.
- 12 cards (one per `TOPICS` entry): icon, status pill, name, desc, button "Kursni ochish".
- Status pill: "(check) Sertifikat olingan" if `s3Best >= 90`, else "Oraliq: X% • Yakuniy: Y%".

### Course workspace (`course-workspace`)
- "← Barcha sohalar" back link, topic title.
- Stage badges "1. Ma'ruza", "2. Oraliq (80%+)", "3. Yakuniy (90%+)"; green when read / `s2Best >= 80` / `s3Best >= 90`.
- Lecture block "1-bosqich: Qisqacha ma'ruza matni": one `<p>` per paragraph (plain text).
- Three stage cards:
  - Stage 1: button "(check) Ma'ruzani o'qidim".
  - Stage 2: status "Avval ma'ruzani o'qib tasdiqlang." or "Eng yaxshi natija: X% (o'tish: 80%)"; button "Oraliq testni ishlash" (disabled until read).
  - Stage 3: status "2-bosqichdan kamida 80% to'plang." or "Eng yaxshi natija: Y% (sertifikat: 90%+)"; button "Yakuniy testni ishlash" (disabled until `s2Best >= 80`).
- Stage tests run in the shared quiz screen; finishing goes to the shared results screen (03).

### Results after a course stage
- Toasts: stage 2 ">= 80: 3-bosqich ochildi" / "Oraliq test: X%. Keyingi bosqich uchun 80%+ kerak."; stage 3 ">= 90: Namunaviy Sertifikat ochildi" / "Yakuniy test: X%. Sertifikat uchun 90%+ kerak.".
- Certificate generator box visible only for stage 3 with percent >= 90.
- Certificate subtitle: "\"<topic name>\" o'quv kursini muvaffaqiyatli tugatdi"; rest of the layout as in 03.

## Rules
- Stage 1: clicking "Ma'ruzani o'qidim" sets `read = true`. No reading-time or scroll check.
- Stage 2 (Oraliq): 15 questions, mode practice (instant feedback, answer locks after first click), no timer. Pass: `percent >= 80` (12/15).
- Stage 3 (Yakuniy): 20 questions, mode exam (no feedback, answers changeable), timer 12 min, auto-finish at 0. Pass: `percent >= 90` (18/20).
- Percent = `Math.round(correct / total * 100)`; unanswered = wrong; grade letter shown per 03 scale.
- Best scores only: `s2Best = max(old, percent)`, `s3Best = max(old, percent)`. Unlimited retakes, no cooldown, no attempt limit.
- Question pool `getTopicPool(topic)`: `[...questionsBank, ...CERT_Y1_EXTRA]` filtered by topic, shuffled with biased `sort(random)`; if fewer than 20, topped up from other topics (never happens: smallest topic has 62). Stage 2 takes first 15, stage 3 first 20, drawn independently (overlap between stages and retakes is normal).
- Pool includes the topic's 5-6 open-answer questions (03 bug: in practice mode their feedback always says wrong).
- Seen tracking (`pickSmartQuestions`) is not used here; options are not shuffled.
- Gating is UI-only: stage buttons are just `disabled`.
- If a stage result arrives with no progress row, the default is `{read: true, s2Best: 0, s3Best: 0}`.
- Retry from results ("Qayta ishlash") drops `courseMeta`: the retry does not update progress, and because the result is no longer a course result, the certificate box is shown at any score. Stage 3 retry also gets 20 min (N x 60 s) instead of 12.
- Certificate can only be generated on the results page immediately after the qualifying attempt; there is no way to reopen or re-download it later, although the course card keeps saying "Sertifikat olingan".
- XP/coins: same as every test (03): 10 coins per first-ever correct question + 20 bonus if >= 80% and >= 5 new correct; XP += coins; attempts +1; best %/grade updated. No course-specific reward.
- No PRO gating and no login required.

## Data
- `LECTURES`: object keyed by topic id -> array of strings. 12 topics x 6 paragraphs = 72 paragraphs, about 22k chars. Each paragraph is "N. Heading: body" (heading embedded in text, no separate field, no title).
- Fallback `getLectureForTopic`: 3 generic paragraphs if a topic has no lecture (unused today: all 12 exist).
- Shape mismatch: the audio library code expects `LECTURES[id].title` and `.paragraphs` and throws TypeError on the array (audio documented elsewhere).
- Course questions: from `DEFAULT_QUESTIONS` + `CERT_Y1_EXTRA` (counts in 03). No course-specific question bank.
- Progress, localStorage `myhuquqpro_course_progress_v1`: `{ [topicId]: { read: boolean, s2Best: 0-100, s3Best: 0-100 } }`. Not included in the cloud sync, so lost on another device or after clearing storage.
- Rebuild entities:
  - `lecture` (topic_id, order, heading, body).
  - `course_progress` (user_id, topic_id, read_at, s2_best, s2_passed_at, s3_best, s3_passed_at).
  - `attempt` rows with kind `course_s2` / `course_s3` (shared with 03).
  - `certificate` (id/public code, user_id, topic_id, attempt_id, score, holder_name, issued_at).

## Rebuild notes
- Enforce stage order on the server: refuse stage 2 attempt without read, stage 3 without `s2_best >= 80`; compute pass from the server-scored attempt.
- Stage 3 timer server-side (deadline on attempt); persist in-progress attempt.
- Issue the course certificate server-side when stage 3 >= 90; make it re-downloadable from profile and verifiable by public ID.
- Certificate name: from account profile (or confirmed once), not free text each time.
- Store lecture text in DB (admin-editable) with explicit heading field; split "N. Heading:" prefix during migration.
- Retry must keep course context (or be disabled for course attempts).
- Shuffle options per attempt (answer key is B-heavy, see 03).
- Decide whether open-answer questions belong in stage tests.

## Open questions
- Should the course (or the certificate) be PRO-only? Currently fully free.
- Retake policy: unlimited immediate retakes (current), or cooldown / attempt limit for stage 3?
- Should "read" require a minimum time or scroll-to-end?
- Should stage 2/3 avoid repeating questions across retakes (seen-aware selection like practice)?
- Is the course certificate meant to look official (seal with project lead name) or clearly marked "namunaviy" (sample)? Toast calls it "Namunaviy Sertifikat".
