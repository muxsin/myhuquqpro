# 0019 · Certificate level comes from demo and exam

## Context

The home page shows a visitor's approximate certificate grade. A single-topic practice says nothing about the whole exam, and a random demo draw could miss a topic.

## Decision

- The level check is the existing `demo` attempt, not a new kind.
- `level` is the best finished `demo` or `exam` percent, retries excluded. `bestPercent` and `bestGrade` are unchanged and still count practice.
- The demo draws evenly from topics, unseen first; the remainder comes from any topic.

## Consequences

No migration. Two questions per topic is a hint, not a measurement, so copy calls the demo grade approximate.
