# Data handling and reporting

Please report a suspected data disclosure privately to the repository owner. Keep tokens, site names, account identifiers and real issue text out of public reports. Include a minimal reproduction with fictional records.

## Access boundaries

The Forge resolver uses the account and issue supplied by Forge context. It reads Jira as the user before returning application data. Role labels describe the work and confer no Jira permissions. Rovo has a read-only action. The standalone demo simulates users and cannot modify Jira.

A saved card, its expected values and historical observations can be read by viewers of the parent issue. Use only evidence appropriate for that entire audience, including when referring to linked issues. Do not copy restricted comments into handoffs. Review visibility changes and retention before any production rollout.

Keep local values in ignored .env.local. Rotate any accidentally exposed credential. Never host the local runner publicly. Anyone able to use its local session can act as the configured test accounts. The optional similarity check sends only hardcoded sample sentences to Superlinked.

## Recovery and retention

Each write checks a revision. The Forge adapter uses a short-lived issue lock. Jira and application storage commit independently, so a network interruption can leave an uncertain assignment. Reconcile against Jira before resubmitting. An observed assignee alone cannot establish who made a change. A stopped preflight cannot create a receipt. A crash before write confirmation is persisted can require manual review.

One issue record retains at most five recent receipts, three previous preparations and thirty events. The engine may prune earlier to stay within its size budget. Receipts capture history within that window. They are neither permanent audit storage nor cryptographic proof.

Before wider rollout validate user and project permissions, expired locks, simultaneous review, Rovo identity and data visibility on a development site.
