# RelayProof · Continuously verifiable handoffs for Jira

**What changed since QA accepted this issue?** RelayProof pairs every Jira handoff with deterministic SHA-256 evidence digests, role-based evidence contracts, dependency-aware impact analysis, and an immutable hash-chained receipt trail. When requirements drift after approval, RelayProof isolates the exact changed claim, identifies impacted downstream handoffs, notifies the approver, and supports in-place re-verification without erasing historical receipts.

[Open RelayProof.html](RelayProof.html) · [Judge walkthrough](DEMO.md) · [Live test results](DEMO.md#live-jira-test-results) · [Jira setup](START-HERE.md) · [Verification](#verification)

Open [RelayProof.html](RelayProof.html) directly in a modern browser. No account or installation is required. Sample records and simulated identities stay in your browser. Use **Reset issue** to replay.

## One payment issue, end-to-end verifiable relay

Asha implements payment retries. Ravi reviews the change and proposes Maya for QA. The original plan allowed three retries, but the issue now requires five. The timeout is still 30 seconds.

| PAY-142 | Retry limit | Timeout | Human review & verification | Owner |
| --- | --- | --- | --- | --- |
| Ravi sends the brief | 3 proposed, 5 required | Supported | Pending, acceptance blocked (Strict) | Ravi |
| Maya returns it | Conflicting | Supported | Returned with a reason | Ravi |
| Ravi corrects it and Maya accepts | 5 matches 5 | Supported | Acknowledged · SHA-256 receipt chained | Maya |
| Requirement changes to 7 | 5 accepted, 7 required | Supported | **Outdated** · Downstream impact & QA alert | Maya |
| Maya re-verifies in-place | 7 matches 7 | Supported | **Re-verified** · New receipt linked to original | Maya |
| Relay continues to Security & Release | 7 matches 7 | Supported | 5-role timeline (`Asha → Ravi → Maya → Neel → Leena`) | Leena |

**Try it**. Choose **Review as Maya**, return with a reason, switch to Ravi and edit the expected value to 5. Watch the evidence & role contract preview update. Send, review as Maya and accept. Select **Set retry limit to 7** to see the drift alert, SHA-256 hash diff table, and dependency-aware impact analysis. Re-verify in-place, continue the relay to **Security (Neel Mehta)** and **Release (Leena Das)**, click **Verify audit chain ✓**, inspect the **Rovo agent context · Read-only preview**, and **Export receipts ↓**.

## How much review does the work need?

| Sample | Policy | Transfer rule |
| --- | --- | --- |
| PAY-142 | Strict | Highest or Critical priority or a security label requires matching evidence and explicit acceptance. |
| WEB-28 | Standard | The recipient can accept unresolved evidence after explicitly acknowledging the warning. The evidence keeps its original status. |
| DOC-7 | Quick | Lowest priority plus the routine label permits direct assignment unless a stronger rule applies. |

Project rules and 5-role evidence contracts (`Developer → Reviewer → QA → Security → Release`) live in [policy.js](src/policy.js). Changed evidence or policy invalidates a pending acceptance and flags accepted approvals as `Outdated`.

## How a transfer works

```mermaid
flowchart LR
  Panel[Jira issue panel] --> Resolver[Forge resolver]
  Agent[Rovo read action] --> Context[Read-only agent context]
  Context --> Engine
  Resolver --> Engine[SHA-256 verification, contracts & impact]
  Engine --> Review{Review required?}
  Review -->|Yes| Recipient[Recipient decision]
  Recipient -->|Return| Panel
  Recipient -->|Accept| Verify[Recheck revision and owner]
  Review -->|Quick| Verify
  Verify --> Jira[Assign and read back Jira]
  Jira -->|Confirmed| Receipt[Hash-chained receipt in KVS]
  Jira -->|Uncertain| Reconcile[Reconcile before retry]
```

The Rovo action reads context only (`handoff-context`). No agent can accept a handoff or initiate assignment through that action. Comments and advisory contradiction signals never override deterministic SHA-256 and Jira checks.

The [engine](src/core.js) checks up to eight structured claims (`Field: value` description lines, `Issue status`, `Issue priority`, and `Linked KEY-123 status`), computes SHA-256 digests for context, claims, and chained receipts, and runs dependency-aware impact analysis across confirmed handoffs and downstream pipeline roles.

## Verification

Use Node 24.22.1+ in the 24 series or Node 26.12.1+ with the pinned Forge CLI.

```sh
npm ci
npm run verify
```

The verification command runs all Node tests, builds both Forge and standalone interfaces (`RelayProof.html`), and exercises the generated HTML and shared Jira panel with jsdom.

| Check | Reproduce | Scope |
| --- | --- | --- |
| Verification, contracts & impact | [RelayProof tests](tests/relayproof.test.js) | Role contracts, drift + re-verification, SHA-256 tamper & pruned-chain checks, advisory contradictions, dependency-aware impact analysis. |
| Claim isolation | [Drift matrix](tests/drift-matrix.test.js) | 16 synthetic combinations, 32 of 32 changed claims detected and 0 false alerts across 32 unchanged claims. |
| Transfer failure | [Lifecycle tests](tests/lifecycle.test.js) | Revoked assignability, external owner change, and blocked write followed by manual reassignment. |
| Interface & security | [DOM tests](tests/demo.integration.js) | Strict, Standard, Quick, drift + re-verify, 5-role relay, audit chain verification, Rovo preview, external-owner & XSS escaping. |
| Jira adapter | [REST tests](tests/jira.test.js) | Mocked endpoints, assignment body and Jira document parsing. |

These examples measure defined inputs only. The local runner also completed a two-account Jira Cloud transfer (`IGX-1`; see [DEMO.md](DEMO.md#live-jira-test-results)). Native Forge installation, concurrent users and live Rovo behavior require validation on an installed development site.

## Deployment and boundaries

- **Standalone demo (`RelayProof.html`)** uses fictional records and local storage. It makes no external requests.
- **Local Jira runner** uses authorized test accounts and saves receipts locally in `.relayproof-data/`. See [START-HERE.md](START-HERE.md). Keep the server on loopback.
- **Forge app** uses user-context Jira calls, a resolver, installation storage with locking, and a read-only Rovo action. Jira owns the assignee.
- **Optional Superlinked experiment** sends two fixed synthetic sentences only. Run `node --env-file=.env.local sie-check.js`. Three and five retries can have high semantic similarity (`0.9359`) while the numbers disagree. No similarity score affects transfer policy.

See [data handling and limitations](SECURITY.md), [developer handoff](HANDOFF.md) and [MIT license](LICENSE).
