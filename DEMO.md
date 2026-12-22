# Integrix judge walkthrough

Download [Integrix.html](https://github.com/Yuvraj0967/intergix-/raw/refs/heads/main/Integrix.html) and double-click the saved file. Use PAY-142 and Reset issue before each presentation. The demo runs the transfer engine with fictional Jira records and simulated identities. No external service is needed.

**0:00–0:30** Asha completed development and Ravi owns review. Read the comments. The original plan allowed three retries, and the requirement now says five.

**0:30–1:05** Show Maya's QA brief. The timeout matches. The retry count conflicts. Open the policy explanation to show why Highest priority triggers Strict review.

**1:05–1:45** Select **Review as Maya**. Acceptance is disabled. Select **Return with reason**, then **Return to sender**. The reason is editable.

**1:45–2:20** Switch to Ravi. Choose **Edit handoff**. Replace Expected value 3 with 5. Send for review, review as Maya, then **Accept & take ownership**. Both claims now match.

**2:20–3:05** Select **Set retry limit to 7**. One of two claims changes. Maya keeps ownership. The human acknowledgement remains visible while the retry evidence conflicts.

**3:05–3:30** Select **View receipt**. The accepted count remains 5. Export receipts to show the original snapshot and operation ID. To reverify, open Prepare next handoff and submit a new revision with the updated value to another recipient.

For Standard review select WEB-28 and change the duration to a different value before sending. The recipient must explicitly acknowledge the warning. DOC-7 shows Quick assignment without acknowledgement. Both use the same evidence checks.

## Live integrations

See START-HERE.md for local Jira setup. Use only authorized development accounts and disposable test data. For Superlinked, put SIE_API_KEY in the ignored .env.local and run `node --env-file=.env.local sie-check.js` or use Compare sample retries in the local Jira panel. Only two fixed sample sentences are submitted. No Jira content is sent. A high similarity score cannot establish matching counts.

No real Jira, Forge, Rovo or SIE result is implied by the sample demo. Do not present these sample outcomes as measured productivity improvements.
