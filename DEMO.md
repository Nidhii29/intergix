# RelayProof judge walkthrough

Open [RelayProof.html](RelayProof.html) in any modern browser. Use `PAY-142` and **Reset issue** before each presentation. The demo runs the full deterministic transfer engine with fictional Jira records and simulated identities. No external service is needed.

**0:00–0:30** Asha completed development and Ravi owns review. Read the comments and the purple **Rovo Advisory** card. The original plan allowed three retries, while the description now requires five. Comments are flagged as advisory contradictions without overriding deterministic checks.

**0:30–1:05** Show Maya's QA brief, the SHA-256 verification strip, and the QA evidence contract. The timeout matches (`Supported`); the retry count conflicts (`Conflicting`). Open **Why this review policy?** to show why Highest priority triggers Strict review.

**1:05–1:40** Select **Review as Maya**. Acceptance is disabled. Select **Return with reason**, then **Return to sender**.

**1:40–2:15** Switch to Ravi. Open **Edit handoff**, replace Expected value `3` with `5`, and watch the live evidence & role contract preview turn green. Send for review, review as Maya, then click **Accept & take ownership**. Both claims match and a SHA-256 receipt is chained into Transfer history.

**2:15–2:55** Select **Set retry limit to 7**. Only the retry claim drifts (`Timeout` stays `Supported`). Maya keeps ownership, the **Context Drift Detected** banner alerts QA, the **Dependency-Aware Impact Analysis** panel highlights affected handoffs and downstream roles (`Security → Release`), and the hash diff table shows the exact SHA-256 transition.

**2:55–3:30** Enter a re-verification note and click **Re-verify against current context**. Maya's approval becomes `Re-verified` with a new hash-chained receipt while the original QA receipt (`Observed 5`) remains immutable in Transfer history. Click **Verify audit chain ✓**, inspect **Rovo agent context · Read-only preview**, and click **Export receipts ↓**.

**Continuing the 5-role relay:** Open **Prepare next handoff**, select **Security** and **Neel Mehta**, set the retry claim to `7`, and send. Review as Neel and accept. Repeat with **Release** and **Leena Das**. The shared ownership timeline now shows all five people (`Asha → Ravi → Maya → Neel → Leena`).

For Standard review select `WEB-28` and change the duration before sending; the recipient must explicitly acknowledge the warning. `DOC-7` shows Quick assignment without acknowledgement. Both run the same deterministic evidence checks.

## Live integrations

See [START-HERE.md](START-HERE.md) for local Jira setup. Use only authorized development accounts and disposable test data. For Superlinked, put `SIE_API_KEY` in the ignored `.env.local` and run `node --env-file=.env.local sie-check.js` or use **Compare sample retries** in the local Jira panel. Only two fixed sample sentences are submitted. No Jira content is sent. A high similarity score cannot establish matching counts.

No real Jira, Forge, Rovo or SIE result is implied by the sample demo. Do not present these sample outcomes as measured productivity improvements.

## Live Jira test results

Two authorized test accounts used the local runner against Jira Cloud on `IGX-1` (`PAY-142` is the equivalent offline example):

| Check | Observed result |
| --- | --- |
| Strict review | The engine rejected acceptance of 3 retries against a requirement of 5. The timeout matched. |
| Return and revision | The QA account returned the handoff. The sender corrected the claim to 5 and resubmitted. |
| Assignment | The QA account accepted. An independent Jira read confirmed the new assignee. |
| Drift | Changing the requirement to 7 flagged only the retry claim. The timeout stayed at 30 seconds, QA retained ownership and the original receipt still recorded 5. |

A separate Superlinked comparison of two synthetic sentences returned `0.9359` cosine similarity. The exact retry counts still conflicted. These results cover one controlled example and do not establish production reliability or a native Forge deployment.
