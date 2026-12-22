# Run RelayProof

## Local Jira API integration (no npm packages needed)

1. Copy .env.example to .env.local if it does not exist.
2. Fill in the site, email, Jira API token, and issue key of a development issue you own. The token must work with Jira Cloud basic authentication using an atlassian.net site origin. Do not use production issues. An optional second test account must use its own credentials, not another person's token without authorization.
3. In this folder, run:

```powershell
npm run jira:check
npm run jira:run
```

4. Open http://127.0.0.1:8765. The identity dropdown shows the authenticated test accounts. Actual Jira assignment occurs only when you click the transfer action and Jira grants permission. The runner stores receipts in .relayproof-data locally.
5. Use one test issue with Highest priority, description lines Retry limit: 5 and Timeout: 30 seconds. Send a QA handoff with expected Retry limit 3 and additional claim Timeout: 30 seconds. The receiver cannot accept until corrected. Resubmit with 5; accept with the recipient's account. Edit the Jira description to Retry limit: 7 and refresh the panel. The timeout claim stays supported; only the retry claim changes.

The server binds only to loopback and keeps keys out of browser responses. Shut down with Ctrl+C. Anyone with access to your local machine and server session could use the configured test identities, so do not expose the server or use it as a shared application. The local runner and Forge storage are independent. They do not sync handoff records.

## Forge installation

Install a supported Node version, then run the following in a clean checkout. Use your own developer space and a development site. Review the terms, billing responsibility and requested scopes in the CLI. Register once per app, then retain your app ID locally.

```sh
npm ci
npm run verify
npx forge login
npx forge register
npx forge lint
npx forge deploy -e development
npx forge install -e development
```

Select Jira during installation. Test two accounts with permission to view and assign the sample issue. Confirm the new assignee in Jira after acceptance. Edit one requirement from another window and verify that the panel reloads or offers to preserve a draft. Ask Rovo which claims changed and verify its answer against the issue and receipt.
 Forge deployment requires npm access and your own authenticated Forge CLI. The Rovo agent uses its Forge action, without an external LLM API key.

## Offline demo

Open RelayProof.html. It uses sample data only. Demonstrate the same workflow, switching test identities using the "Act as" control, and edit the requirement using the local control.

## Verification

npm test runs the Node tests. npm run demo rebuilds the offline HTML. The mock Jira tests verify REST paths, authentication construction, ADF extraction and assignment request formatting. Live Jira and Forge verification require valid credentials and network access. Never claim a successful deployment based on the offline demo.
