# RelayProof developer handoff

## Goal

Build a native Jira Forge issue panel with explicit role-aware engineering handoffs, separate claim evidence and recipient acknowledgement, and actionable drift detection. Jira owns the actual assignee. Rovo produces role-specific explanations from authorized context.

## Current code

- src/core.js: policy engine, SHA-256 digests & hash-chained receipts, multi-claim checks, dependency-aware impact analysis, transfer/re-verify/reconciliation, and Rovo context builder.
- src/index.js: Forge resolver, Jira asUser REST calls, KVS lock and Rovo action.
- src/jira-client.js: direct Jira Cloud REST client and ADF parser.
- local.js: loopback-only test runner using separate authenticated test accounts.
- ui/: shared panel, offline simulator and local/Jira Forge adapters.
- src/semantic.js: optional SIE embedding comparison; advisory only.
- tests/: Node unit and mocked API tests.

## Next work, in order

1. Run npm ci, npm test and npm run build. See DEMO.md for the guided sample. Browser flow tested through selective drift. The UI builds and the verification suite covers engine and DOM scenarios. Forge lint requires app registration.
2. Configure a development Jira site and two separately authorized test accounts with Browse Projects and Assign Issues permissions. Use .env.example as template. npm run jira:check then npm run jira:run. Test actual reassignment and reload. See START-HERE.md.
3. Register, build, lint, deploy and install Forge against the development site. Verify manifest schema, storage lock behavior and exact module availability. Never commit a token. Verify native integration and Rovo action identity using real users.
4. Improve the role-specific brief using Rovo. Cite accessible comment IDs and source locators; do not blindly trust discussion or AI output.
5. Harden ownership consistency, event-driven freshness monitoring, retention and concurrency. Test external Jira reassignment, failed writes, and permission denial.
6. Optional Superlinked SIE: use an API key provided locally, run node --env-file=.env.token.local sie-check.js on synthetic strings. Add opt-in semantic advisory comparisons only with explicit authorization for data sent to SIE. Similarity does not establish agreement; a change from three to five retries may have high similarity. Keep the deterministic result independent.

## Evidence and limitations

Offline and mock tests are not live Jira or Forge deployment. Two authorized test accounts completed a Jira Cloud transfer through the local runner. See DEMO.md for the observed results. SIE credentials remain outside the repo; the synthetic SIE comparison succeeded (`0.9359` similarity). No Jira data was sent to Superlinked. No cross-project permission or policy administrator UI, scheduled rechecks, PR/CI/Confluence verification or external agent write access yet.

## Security

Public repository: do not add .env.local, .env.token.local, .relayproof-data, API tokens or real Jira content. Rotate exposed tokens. Forge storage and local simulator state are separate. Never use the local runner as a shared production server.

Official references:
- https://developer.atlassian.com/platform/forge/
- https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/
- https://superlinked.com/docs/cloud/quickstart
