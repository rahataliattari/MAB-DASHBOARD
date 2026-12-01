# MAB Security Cutover — Go / No-Go Checklist

## Current decision
**NO-GO for production cutover.** The current review branch contains documentation and review candidates, not a complete tested replacement. Keep the live frontend and active Apps Script deployment paired as they are until every gate below is passed.

## Gate A — prerequisites
- [ ] Confirm the exact active Apps Script project and deployment version.
- [ ] Make a protected backup of the live spreadsheet and Apps Script source.
- [ ] Prepare a separate test spreadsheet with synthetic users only.
- [ ] Confirm who may edit the Apps Script project and user spreadsheet.
- [ ] Define an independently verified account-recovery process.
- [ ] Approve the lockout policy: timed cooldown or documented manual recovery.
- [ ] Confirm the registration capacity rule and exact pending/approved status values before implementing signup.

## Gate B — backend candidate
- [ ] Review the complete replacement source as one coherent Code.gs, not as an isolated snippet.
- [ ] Confirm Script Property PIN_PEPPER is generated and stored securely in the test project.
- [ ] Benchmark the 12,000-round custom HMAC verifier on Apps Script, including concurrent login attempts and execution limits.
- [ ] Verify the form parser rejects malformed percent escapes and oversized request bodies without changing sheet data.
- [ ] Verify leading zeroes in mobile and PIN values survive sheet reads/writes.
- [ ] Verify generic failures for unknown, blocked, wrong-PIN, and device-mismatch accounts.
- [ ] Verify failed-attempt counter, lockout, authorized recovery, and audit log.
- [ ] Verify migration on a copy, in bounded batches, with row counts reconciled before and after.
- [ ] Verify migration cannot accidentally re-hash already migrated or non-PIN data.
- [ ] Verify GET requests cannot authenticate and query-string credentials are ignored.
- [ ] Verify POST response JSON can be read from the actual GitHub Pages origin in Android Chrome and Edge.

## Gate C — offline grant
- [ ] Complete the fixed-vector server-sign / browser-verify interoperability test.
- [ ] Confirm the private signing key never leaves the server and the public key alone is embedded in the client.
- [ ] Test signature tampering, malformed grants, unknown key versions, and key rotation.
- [ ] Test the proposed maximum 72-hour expiry and confirm app reopen cannot renew it offline.
- [ ] Test forward/backward clock changes and expiry while the app remains open.
- [ ] Test browser restart, device restart, cleared site data, browser-profile change, and copied storage.
- [ ] Test server-side revocation and confirm it takes effect on the next successful reconnection.
- [ ] Document that revocation cannot be immediate while the device is offline and storage copying is not fully preventable.

## Gate D — complete frontend/backend integration
- [ ] Convert login to POST body and remove credentials from all request URLs.
- [ ] Convert signup separately only after its server-side capacity and approval rules are confirmed.
- [ ] Convert telemetry separately; do not trust client-supplied identity or privileged event fields.
- [ ] Confirm no-cors is not used where the frontend must read and validate the response.
- [ ] Confirm authentication/API requests are never cached by the Service Worker.
- [ ] Test approved, pending, blocked, wrong PIN, locked, changed device, expired grant, revoked grant, online, offline, and server-outage states.
- [ ] Confirm the frontend and backend are released as a matched pair.
- [ ] Confirm rollback restores a compatible frontend/backend/session format.

## Gate E — final release authorization
- [ ] Independent reviewer signs off the code and test evidence.
- [ ] Owner explicitly approves the exact release commit and deployment window.
- [ ] Owner explicitly authorizes spreadsheet migration, if required.
- [ ] Confirm monitoring and rollback operator are available during release.

## Release rule
A failed or unchecked mandatory item means **NO-GO**. Do not merge, deploy, migrate PINs, alter production keys, or change the live Apps Script deployment based only on this checklist.

## Evidence record
For each test, record: date/time, test environment, app/browser version, test account identifier (synthetic only), expected result, actual result, pass/fail, and relevant redacted logs. Never record raw PINs, pepper, private keys, full grant tokens, or production personal data.
