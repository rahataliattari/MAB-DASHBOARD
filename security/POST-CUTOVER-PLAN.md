# Secure Login POST Cutover — implementation plan

## Status
Design/review note only. Do not paste or deploy this file as the active Apps Script yet.
The current production frontend still calls doGet for login and signup. The supplied complete Code.gs has only doGet; it does not include signup or activity-log handlers.

## Why this must be a coordinated cutover
- Current login sends mobile, PIN and device ID in the query string.
- Current sheet stores PIN in plaintext.
- The current doGet compares the submitted PIN directly to the sheet value.
- If PINs are migrated to hashes before the frontend/backend are switched together, the current GET login will stop working.
- Apps Script ContentService POST response behavior must be tested from the actual GitHub Pages origin before switching the live frontend. A successful POST request alone is not proof that the browser can read its JSON response.

## Required backend changes
1. Add a doPost handler that reads only POST body parameters; do not accept credentials from query parameters.
2. Store PINs as salted, keyed hashes, not plaintext. Keep the pepper in Script Properties, not in Code.gs or the browser.
3. Provide a one-time migration that converts every existing PIN to a salted hash under a script lock. Verify row counts and take a protected spreadsheet backup first.
4. Keep the current five-failure lockout, but add an administrator-controlled reset procedure and audit trail.
5. Validate mobile, PIN, device and action lengths; return generic login failures so callers cannot enumerate registered numbers.
6. Remove the old credential-bearing doGet path at cutover. Do not leave a fallback that accepts PINs in URLs.
7. Keep the signup flow disabled until a matching POST signup handler is implemented. The supplied Code.gs does not contain one.
8. Do not return K_B64 as a long-term secret. It is delivered to the browser and must be treated as client-visible material. Plan a separate offline-key/session redesign.

## Frontend cutover
- Replace login fetch query parameters with a POST body using a simple form encoding (avoid JSON preflight unless the endpoint is proven to support it).
- Never put PIN, mobile, device ID, or event payloads in the URL.
- Do not switch to `mode: no-cors`: an opaque response cannot be parsed or reliably authenticated.
- Test the real Apps Script deployment from the deployed GitHub Pages origin on Android Chrome/Edge.
- Verify success, wrong PIN, blocked user, five failed attempts, device mismatch, offline mode, and server outage.
- Inspect browser network logs and confirm credentials are absent from all request URLs.
- Only after these tests pass should the new Apps Script deployment URL be published in config.json.

## Required deployment sequence
1. Back up the active spreadsheet and current Apps Script deployment.
2. Prepare and review the complete replacement Code.gs, including login and any required signup/activity endpoints.
3. Test POST response readability from the real web origin using a separate test deployment and test account.
4. Deploy the backend candidate.
5. In one controlled release, switch frontend and config.json to the candidate.
6. Migrate existing PINs and verify all account states.
7. Remove old deployment access after successful validation.

## Current safe decision
Keep the existing GET login unchanged on the live site until the complete replacement backend and frontend are tested together. The draft PR must remain unmerged.


## Candidate added to this review branch
A review-only implementation now exists at `security/secure-post-backend-candidate.gs`.
It adds a POST-only login handler, form-body parsing, salted HMAC-SHA256 PIN hashes using a Script Property pepper, a one-time PIN migration routine, generic login failures, and a GET handler that refuses authentication.

Important limitations:
- This is a candidate, not a deployed backend.
- It now returns the legacy `k` response field from Script Property `MAB_APP_DECRYPTION_KEY_B64` after successful POST authentication. This preserves that response field, but does not make the candidate a drop-in replacement: the live frontend still sends GET and the candidate rejects GET authentication.
- Signup and activity logging are not implemented because their server-side contracts were not supplied.
- The five-attempt lock remains until a separately controlled admin reset/audit workflow is implemented.
- Apps Script cross-origin POST response readability remains unverified. A browser test from the actual GitHub Pages origin is mandatory.
- Do not run `migratePinsToHash()` until a protected spreadsheet backup exists and `PIN_PEPPER` has been securely set in Script Properties.
- Do not deploy this candidate or change the production deployment URL yet.


## Administrator lockout recovery added
The candidate now includes `adminUnlockUser(mobile)`. It is a manual Apps Script-editor function (not a web endpoint), resets the selected user's failed-attempt counter, and appends a masked-mobile audit record to the `سیکیورٹی لاگ` sheet with timestamp, previous failure count, and executing account when Google exposes it.

Operational caution: only trusted script/spreadsheet editors should have edit access. If Apps Script cannot identify the executing account, the audit row explicitly records that limitation; it does not claim a verified administrator identity.


## PIN hash hardening update
The review candidate now uses versioned `v2` salted, peppered, iterated HMAC-SHA256 (12,000 rounds) rather than a single fast HMAC. This is a custom key-derivation construction, not standards-compliant PBKDF2. The old candidate format `v1` is not a deployed format and is not accepted by the updated candidate; regenerate the candidate migration only after a protected backup. Benchmark login latency and Apps Script execution limits in a separate test deployment before production use. A short numeric PIN remains inherently low-entropy; use a longer random passphrase/PIN policy where feasible.


## Signup endpoint contract — verified from current frontend
The current signup button sends a GET request with these exact fields:
- `a=signup`
- `nm`: English full name (frontend validation: 3+ characters, letters/spaces)
- `n`: Pakistani mobile in `03XXXXXXXXX` format (11 digits)
- `p`: numeric PIN, 4–8 digits; frontend rejects simple sequences/repeated digits
- `d`: generated 12-character device code
- `t`: client timestamp

The frontend expects JSON:
- `{ok:true}`: show “registration successful / approval pending”, hide signup form, show WhatsApp approval prompt.
- `{ok:false,r:'exists'}`: tell user number already registered.
- `{ok:false,r:'full'}`: tell user registration is closed/full.
- Any other failure: generic registration failure.

The supplied complete Apps Script source has no signup handler, and its seven-column user sheet only documents mobile, name, PIN, status, device, last login, and failed attempts. It does not establish how registration capacity is configured, whether new rows are automatically pending, or what exact approval state/value is used. Therefore no signup writer has been added: guessing these rules could grant access to unapproved users or bypass the registration cap.

### Required before implementing secure signup
1. Confirm the authoritative registration-cap setting and how “full” is calculated.
2. Confirm the exact pending/approval value stored in column D and the approval workflow.
3. Implement signup as POST body fields `action=signup&nm=...&n=...&p=...&d=...`; ignore client timestamp for security decisions.
4. Enforce server-side validation, duplicate-mobile check, capacity check, and pending-by-default status under a script lock. Store PIN only as the same `v2` salted/peppered hash used by login.
5. Return only the three response shapes above; never echo the PIN or device code.
6. Test duplicate registration, full capacity, concurrent submissions, malformed input, and approval-required login on a separate spreadsheet/deployment before cutover.

### Other verified legacy endpoint
Activity telemetry currently sends GET fields `a=log`, `n`, `d`, and `ev` (JSON event batch). It must be converted separately to POST and must not be allowed to write arbitrary user identity or privileged fields. Keep it out of the signup handler.


## POST form parser correction and test vectors
The candidate parser now converts form-encoded `+` characters to spaces before percent-decoding. This matters for signup names such as `Rahat Ali`; without it, a form-encoded space could be stored as a literal plus sign.

Before cutover, verify these request-body cases against the deployed test endpoint:
- `action=signup&nm=Rahat+Ali` parses the name as `Rahat Ali`.
- `nm=Rahat%20Ali` also parses as `Rahat Ali`.
- `n=03001234567` retains leading zeroes as text.
- `p=001234` retains leading zeroes as text.
- A malformed percent escape returns a generic server/request failure and writes no row.
- Duplicate keys are rejected (not first-value-wins); oversized bodies (over 4096 characters) are rejected.


## Additional login-abuse finding: permanent account lockout
The candidate currently preserves the existing five-failure lock rule: once column G reaches 5, login is refused until an authorized editor runs `adminUnlockUser(mobile)`. This is safer than unlimited PIN guessing, but it creates an account-denial risk: someone who knows a registered mobile number can deliberately submit five incorrect PINs and lock that user out.

Do not expose the editor-only unlock function as a public web endpoint. Before production cutover, choose and approve one policy:
1. **Timed lock:** add a dedicated lock-until timestamp column and automatically clear the lock after a defined cooldown; or
2. **Manual lock:** keep the current behavior, but document the support process, verify identity independently, and monitor the security log.

No lockout policy or sheet schema was changed in this review step. Also benchmark the 12,000-round PIN hash under concurrent logins: the current script-wide lock serializes login requests, so slow hashing can queue other users.


## Offline-session review: localStorage wrapping is not a strong device boundary
Static inspection of the current frontend shows that the plaintext PIN is no longer retained in localStorage, which is a positive change. However, the offline session still stores a wrapped copy of the application key in `dbk_kc`. The wrapping key is deterministically derived in browser JavaScript from a browser/device fingerprint and a client-side salt; the encrypted application bundle and related constants are also delivered to the browser.

This is obfuscation and local tamper resistance at best, not a hardware-backed secret or reliable device authentication. A technically capable user who can inspect the delivered JavaScript and localStorage can reproduce the derivation and recover the wrapped key. The browser fingerprint can also change after browser/device updates, causing legitimate offline access to fail.

**Cutover requirement:** do not describe the current grace-period session as strong device binding or secure revocation. Before production, either accept and clearly document this as a convenience-only offline feature, or redesign it around a server-issued, short-lived signed offline grant with explicit expiry and a realistic revocation limitation. A client-only offline grant cannot be instantly revoked while the device remains offline. Test both device-change failure and storage-copy scenarios.


## Offline access: safer design proposal (not implemented)
A signed offline grant can prevent casual editing of the offline expiry, but it cannot make browser-delivered application code or keys secret. Treat it as an entitlement/expiry check, not as encryption or strong device authentication.

### Proposed grant fields
- `v`: grant format version.
- `sub`: opaque user identifier (avoid storing the full mobile number in the grant).
- `device`: random installation identifier, stored locally; useful for detecting ordinary copies but not resistant to a determined user copying browser storage.
- `iat` and `exp`: server-issued creation and expiry times; never trust the client clock as the sole expiry control.
- `keyVersion`: identifies the server-side app-key generation; do not put a PIN, pepper, signing secret, or private key in the grant.
- `jti`: random grant identifier for server-side audit/revocation tracking when the device next reconnects.

### Signature and verification
Use an asymmetric signature: the Apps Script server holds the private signing key; the web app contains only the public verification key. Do not use an HMAC signing secret in frontend JavaScript, because anyone who can inspect the app could extract that secret and mint grants. Select a signature algorithm only after confirming it is supported by Apps Script and Web Crypto on the target Android browsers, and test signature interoperability with fixed test vectors.

### Explicit limitations
- While offline, a device cannot learn that its grant was revoked on the server. Revocation takes effect on its next successful connection, or when the signed grant expires.
- A user with control of the browser can copy local storage and may be able to reproduce the client-side key derivation. A local installation identifier is not hardware-backed.
- Because the application bundle/key is delivered to the browser, a determined user can inspect or extract it. A signed grant does not prevent that.
- If the business requirement is to prevent extraction or guarantee immediate revocation, disable offline access for protected content; a browser-only offline design cannot guarantee either.

### Acceptance decision required before implementation
Choose one policy:
1. **Convenience offline:** keep a short, clearly disclosed offline grace period; use signed grants as tamper-evident expiry checks; accept that storage copying and offline revocation are not fully preventable.
2. **Strict access control:** require online authentication for each protected session and do not decrypt protected content offline.

No grant format, key handling, frontend behavior, or production endpoint has been changed by this proposal. Do not deploy it without browser compatibility tests and a separate reviewed implementation.


## Owner decision: retain convenience-mode offline access (2026-12-01)

The owner selected **Convenience offline** rather than strict online-only access.

Implementation direction:
- Retain a limited offline grace period, with a signed server-issued grant as a tamper-evident entitlement/expiry check.
- Use the existing 3-day setting (DEF_GRACE=3) as the proposed initial maximum, subject to explicit end-to-end tests and confirmation that the setting is applied consistently. Do not silently extend it.
- Require successful online revalidation when connectivity returns; apply server-side revocation then.
- Keep the limitations above visible: no instant offline revocation, no hardware-backed device identity, and no guarantee against copying browser storage or extracting browser-delivered code/keys.
- Do not put PINs, PIN hashes, pepper, signing secrets, or private signing keys in the grant or frontend.
- The signed-grant design remains **not implemented**. This decision authorizes planning/review only; it does not authorize deployment, migration, or changes to the live app.

Before implementation approval, produce and review: algorithm compatibility test vectors for Apps Script and Android Web Crypto; expiry/clock-rollback behavior; copied-storage and device-change tests; reconnect/revocation tests; and a rollback plan. The grant's signature must be verified with a public key embedded in the client, while the private signing key remains server-side.
