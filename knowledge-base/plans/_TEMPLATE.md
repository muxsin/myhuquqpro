---
id: NNN
title: <short imperative title>
status: idea # idea | inprogress | done
depends: [NNN]
created: YYYY-MM-DD
updated: YYYY-MM-DD
---

# NNN · <Title>

## 1. Goal

One or two sentences: what exists when this is done.

## 2. Spec and decisions

Spec sections, ADRs and owner answers (Q#) this implements, with the rules that matter.

## 3. Approach

The design in a few sentences. Alternatives, one line each on why not.

## 4. Steps

Each step is one small commit.

- [ ] …

## 5. Files

| File | Project / layer | Change |
| ---- | --------------- | ------ |

## 6. Acceptance criteria

- [ ] `bash scripts/verify.sh changed` passes
- [ ] Backend tests: success, 401/403/404/422, abuse cases
- [ ] Front: states (loading, empty, error, locked), uz/ru/en, 1440/768/390, no console errors
- [ ] `code-reviewer` SHIP · `security-reviewer` SECURE
- [ ] knowledge-base and codebase map updated
- [ ] …feature-specific checks

## 7. Risks and notes

Edge cases, follow-ups, open questions.
