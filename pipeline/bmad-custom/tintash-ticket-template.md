---
type: story
title: "[Feature name, exactly as in bdd-scenarios.md]"
parent: ""
covers: []
after: []
refined: false
hitl: false
risk: [low|medium|high]
---

<!-- Epic = one bounded context. Story = one Feature block. For an epic keep Description, Boundaries and References only. -->

# [Feature name]

## Description

[The Feature's own description lines, copied.]

## Requirements

Acceptance criteria. Published from bdd-scenarios.md - do not edit here.

<!-- Paste each scenario of this Feature in a gherkin block, unchanged, including its @scenario tag. -->

```gherkin
@scenario:<BC>-<CAPABILITY>-001
Scenario: [copied]
  Given [copied]
  When [copied]
  Then [copied]
```

## Verification

Verify: `npm run verify:bdd` passes, the tech lead has signed off, and QA has checked staging.

## References

- spec - .github/skills/<bc-name>/bdd-scenarios.md, Feature: [name]
- prd - [path and requirement IDs]
