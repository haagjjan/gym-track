# Architecture Decision Records

This directory stores short architecture decision records for important project tradeoffs.

Use an ADR when a decision changes the long-term direction of the app, such as stack selection, database policy, authentication, API shape, deployment, or major module boundaries.

## Format

Each ADR should use this structure:

```markdown
# ADR 0000 - Short Title

## Status

Proposed | Accepted | Superseded

## Context

What problem or tradeoff forced the decision?

## Decision

What did we choose?

## Consequences

What becomes easier, harder, or constrained because of this?
```

Use sequential numbering and keep each record focused on one decision.

## Records

- [ADR 0001 - Documentation Workflow Guardrails](0001-documentation-workflow.md)
- [ADR 0002 - Application Stack](0002-application-stack.md)
- [ADR 0003 - Framework And Tooling](0003-framework-tooling.md)
- [ADR 0004 - Implementation Readiness](0004-implementation-readiness.md)
- [ADR 0005 - Deployment Target](0005-deployment-target.md)
- [ADR 0006 - Current Muscle Classification and Template Copy Semantics](0006-current-muscle-classification-and-template-copy-semantics.md)
- [ADR 0007 - Canonical Exercise Classifications and Volume Preferences](0007-canonical-exercise-classifications-and-volume-preferences.md)
- [ADR 0008 - Stage 1 Private Observability](0008-stage-1-private-observability.md)
- [ADR 0009 - Private Home-Server Deployment Target](0009-private-home-server-deployment-target.md)
- [ADR 0010 - Encrypted Restic Backups](0010-encrypted-restic-backups.md)
- [ADR 0011 - Secure Single-Owner External Access](0011-secure-single-owner-external-access.md)
- [ADR 0012 - Curated Public Beta Access (superseded by 0022)](0012-curated-public-beta-access.md)
- [ADR 0013 - Public Beta Privacy and Erasure](0013-public-beta-privacy-and-erasure.md)
- [ADR 0014 - Idempotent and Serialized Workout Mutations](0014-idempotent-workout-mutations.md)
- [ADR 0015 - Staging Environment](0015-staging-environment.md)
- [ADR 0016 - Founding Beta Jurisdiction Scope](0016-founding-beta-jurisdiction-scope.md)
- [ADR 0017 - Secure Remote Administration](0017-secure-remote-administration.md)
- [ADR 0018 - Persistent Reverse Backup Tunnel](0018-persistent-reverse-backup-tunnel.md)
- [ADR 0019 - Public Status and Build Evidence](0019-public-status-evidence.md)
- [ADR 0020 - Hands-on Onboarding Demo](0020-hands-on-onboarding-demo.md)
- [ADR 0021 - Mobile App Stack](0021-mobile-app-stack.md)
- [ADR 0022 - Open Public Registration (v0)](0022-open-public-registration.md)

- [ADR 0023 - Mobile Token Auth](0023-mobile-token-auth.md)
- [ADR 0024 - Mobile Static-Export Build Target](0024-mobile-static-export.md)
- [ADR 0025 - Local Workout Logging and Deferred Sync](0025-offline-sync.md)
- [ADR 0026 - Time Sets and Workout Cardio (proposed)](0026-time-and-cardio-tracking.md)
- [ADR 0027 - Muscle Regions (proposed)](0027-muscle-regions.md)

- [ADR 0028 - Half Credit for Secondary Muscle Volume](0028-secondary-muscle-volume.md)
- [ADR 0029 - Sign in with Apple and Google](0029-apple-and-google-sign-in.md)
- [ADR 0030 - Push Notifications (proposed)](0030-push-notifications.md)
- [ADR 0031 - Second Mac Mini as Main Backup Destination](0031-homeserver-backup-destination.md)
