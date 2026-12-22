# Integrix · Evidence-aware handoffs for Jira

**What changed since QA accepted this issue?** Integrix shows the original handoff beside the current Jira evidence. The engineer receiving the work can return a specific claim, accept a corrected revision and see exactly what changed later.

[Download the interactive demo](https://raw.githubusercontent.com/Yuvraj0967/intergix-/main/Integrix.html) · [3½-minute walkthrough](DEMO.md) · [Jira setup](START-HERE.md) · [Verification](#verification)

Save the HTML file and open it in a modern browser. If GitHub displays source, use **Download raw file** on [Integrix.html](Integrix.html). No account or installation is required. Sample records and simulated identities stay in your browser. Use **Reset issue** to replay.

## One payment issue, two separate decisions

Asha implements payment retries. Ravi reviews the change and proposes Maya for QA. The original plan allows three retries, but the issue now allows five. The timeout is still 30 seconds.

| PAY-142 | Retry limit | Timeout | Human review | Owner |
| --- | --- | --- | --- | --- |
| Ravi sends the brief | 3 proposed, 5 required | Supported | Pending, acceptance blocked | Ravi |
| Maya returns it | Conflicting | Supported | Returned with a reason | Ravi |
| Ravi corrects it and Maya accepts | 5 matches 5 | Supported | Acknowledged | Maya |
| Requirement changes again | 5 accepted, 7 required | Supported | Original acknowledgement retained | Maya |

**Try it**. Choose **Review as Maya**, return with a reason, switch to Ravi and edit the expected value to 5. Watch the evidence preview update. Send, review as Maya and accept. Select **Set retry limit to 7**, then **View receipt**. Only the retry claim changes. Export the receipts to inspect both transfers.

## How much review does the work need?

| Sample | Policy | Transfer rule |
| --- | --- | --- |
| PAY-142 | Strict | Highest or Critical priority or a security label requires matching evidence and explicit acceptance. |
| WEB-28 | Standard | The recipient can accept unresolved evidence after explicitly acknowledging the warning. The evidence keeps its original status. |
| DOC-7 | Quick | Lowest priority plus the routine label permits direct assignment unless a stronger rule applies. |

Project rules live in [policy.js](src/policy.js). The policy and its reasons are captured on each revision. Changed evidence or policy invalidates a pending acceptance. Developers, reviewers, QA, security and release teams get different brief prompts.

## How a transfer works

```mermaid
flowchart LR
  Panel[Jira issue panel] --> Resolver[Forge resolver]
  Agent[Rovo read action] --> Context[Visible issue context]
  Context --> Engine
  Resolver --> Engine[Evidence and policy checks]
  Engine --> Review{Review required?}
  Review -->|Yes| Recipient[Recipient decision]
  Recipient -->|Return| Panel
  Recipient -->|Accept| Verify[Recheck revision and owner]
  Review -->|Quick| Verify
  Verify --> Jira[Assign and read back Jira]
  Jira -->|Confirmed| Receipt[Receipt in Forge KVS]
  Jira -->|Uncertain| Reconcile[Reconcile before retry]
```

The Rovo action reads context only. No agent can accept a handoff or initiate assignment through that action. The issue panel listens for [Jira issue changes](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-issue-panel/). It offers a refresh when a draft is open. The transfer service rechecks even if no event arrives.

The [engine](src/core.js) checks up to eight structured claims. Use separate description lines such as `Retry limit: 5`, or fields named `Issue status`, `Issue priority` and `Linked PAY-137 status`. Missing values, ambiguous sources and conflicts are shown separately. Comments are attributed context. Neither comments nor generated text prove that code or tests work.

## Verification

Use Node 24.22.1+ in the 24 series or Node 26.12.1+ with the pinned Forge CLI.

```sh
npm ci
npm run verify
```

The verification command runs the Node tests, builds both interfaces and exercises the generated HTML with jsdom. Run `npm test` for the dependency-free suite or `npm run demo` to regenerate the standalone file.

| Check | Reproduce | Scope |
| --- | --- | --- |
| Claim isolation | [Drift matrix](tests/drift-matrix.test.js) | 16 synthetic combinations, 32 of 32 changed claims detected and 0 false alerts across 32 unchanged claims. |
| Transfer failure | [Lifecycle tests](tests/lifecycle.test.js) | Revoked assignability, an external owner change and a blocked write followed by manual reassignment. |
| Interface | [DOM tests](tests/demo.integration.js) | Strict, Standard, Quick and notification handling with unsaved edits. |
| Jira adapter | [REST tests](tests/jira.test.js) | Mocked endpoints, assignment body and Jira document parsing. |

These examples measure defined inputs only. Live Jira permissions, concurrent users and Rovo behavior require validation on an installed development site.

## Deployment and boundaries

- **Standalone demo** uses fictional records and local storage. It makes no external requests.
- **Local Jira runner** uses authorized test accounts and saves receipts on the local machine. See [START-HERE.md](START-HERE.md). Keep the server on loopback.
- **Forge app** uses user-context Jira calls, a resolver, installation storage and a read-only Rovo action. Jira owns the assignee. A direct native reassignment can occur independently.
- **Optional Superlinked experiment** sends two fixed synthetic sentences only. Run `node --env-file=.env.local sie-check.js`. Three and five retries can have high semantic similarity while the numbers disagree. No similarity score affects transfer policy.

See [data handling and limitations](SECURITY.md), [developer handoff](HANDOFF.md) and [MIT license](LICENSE).
