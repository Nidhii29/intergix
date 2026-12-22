# Integrix

Engineering handoffs for Jira. This project includes an offline simulator, a local Jira REST runner and a Forge Custom UI integration awaiting live installation testing. All use the same JavaScript state machine. See START-HERE.md for credentials and launch instructions.

## Try it now

Extract the ZIP and open Integrix.html in a modern browser with JavaScript and local storage enabled. Sample records persist in that browser. Use fictional data only.

1. On PAY-142, Asha has a proposed retry limit of 3. The description says 5. Choose Maya and send for review.
2. Switch to Maya. Strict review prevents acceptance. Return the card with a reason.
3. Switch to Asha, set Expected value to 5 and resend to Maya.
4. Switch to Maya and accept. Expand the transfer receipt.
5. Edit the requirement to "Retry limit: 7". The live check changes while the receipt retains 5.
6. Try WEB-28 for Standard review and DOC-7 for Quick assignment. Reset each sample separately.

The offline controls simulate identities and Jira responses. They are excluded from the Forge bundle.

## Development

Open this directory in VS Code. Use Node 22 or 24. Run npm test for the dependency-free engine suite and npm run demo to regenerate the standalone page. tests/browser.js is an optional browser smoke harness to append to a disposable copy of the demo after its script, using a clean browser profile. It modifies sample data.

- src/core.js contains policy, evidence matching and transfer state.
- src/index.js contains Jira user-context REST calls, KVS, the resolver and read-only agent action.
- ui/panel.js renders both versions. ui/demo.js provides local fixtures. ui/forge.js invokes the Forge resolver.
- build.js regenerates the demo and static resources. npm run build also bundles the Forge bridge.

## Install in a Jira Cloud development site

Use a network-connected terminal in this directory. The npm dependencies use latest tags pending the first successful install. Review and keep the generated lockfile. Forge requires an Atlassian developer account, site installation rights and appropriate Jira permissions. Use an isolated test site with two test users who can browse and assign issues. For Forge, enter the token in the CLI login prompt. For the local REST runner, use the ignored .env.local file.

```sh
npm install
npm test
npm run build
npx forge login
npx forge register
npx forge lint
npx forge deploy -e development
npx forge install -e development
```

Register once under your own developer account to create app.id in manifest.yml. Resolve any CLI or manifest errors before deploying. Select Jira and the development site in the installation prompts. For later scope changes use the CLI install upgrade flow.

Create a test issue assigned to the sender with Highest priority and a standalone description paragraph reading "Retry limit: 5". Open Integrix from the issue apps menu. Search for the recipient, check the selected account and submit. Have the other user open the same panel. Acceptance attempts a real Jira assignment under that user's permissions. Reload Jira to verify. If it fails, reconcile the current assignee, fix permissions and resubmit. In a Rovo-enabled site, try asking the Integrix agent for the QA brief with the issue key.

## Boundaries

The offline build does not contact Jira. The Forge app requires live installation testing. The panel generates role-specific text from a template. The Rovo action retrieves saved context and current user-visible discussion and links for an agent to explain. There is no automatic comment summarization, scheduled monitoring or external repository integration.

Up to eight case-sensitive Field: value claims per handoff are checked on load, refresh and review. Special fields Issue priority and Linked KEY-123 status check Jira metadata. The parser supports plain description paragraphs. Duplicate fields are unknown. Checks establish agreement with the available Jira evidence only. Strict blocks unsupported transfers. Standard allows explicit acknowledgement despite warnings. Quick is immediate for Lowest priority plus routine. The security label, Highest or Critical overrides Quick. Policy is configured in src/core.js.

All issue viewers can see saved briefs and historical values. Never copy restricted content into cards. Revisions protect against stale submissions and a short KVS lock guards concurrent writes. Jira and storage writes can still race. Reconciliation checks current ownership, not the cause of an external change. Confirmed receipts share one issue record. Before production add history pagination and retention, review data access, and validate lock expiry, concurrent writes, agent identity and assignment permissions in staging. Native Jira reassignment remains possible outside the panel.

[Forge setup](https://developer.atlassian.com/platform/forge/getting-started/) · [Jira REST API](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/)

## Developer handoff

Read [HANDOFF.md](HANDOFF.md) for the remaining Jira/Forge/Rovo and optional Superlinked SIE work.
