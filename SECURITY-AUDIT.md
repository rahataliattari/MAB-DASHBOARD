# MAB Dashboard Security Audit

Status: confirmed findings documented; backend remediation is not complete. This file is on the review branch only and does not change the live site or Apps Script deployment.

## Confirmed frontend findings (uploaded `index (1).html`)

1. **Login credentials are sent in URL query parameters.** The login request sends the mobile number, PIN, device value, and timestamp in a GET URL. URLs can be retained in browser/network logs and intermediary diagnostics.
2. **PIN persistence has been removed on this review branch.** The updated `index.html` no longer saves the entered PIN or automatically logs in using a stored PIN. It clears any legacy `dbk_p` value at startup. The cached offline key/session remains in LocalStorage for the configured offline grace period and still requires separate security review.
3. **The device binding value is generated in the browser.** It is derived from browser/device characteristics and sent by the client. It should not be treated as strong proof that the request comes from an approved physical device.
4. **The offline key is stored client-side.** The cached app key is encrypted using a value derived in client-side JavaScript. This can discourage casual inspection but cannot protect the app from a determined user who can inspect or modify the client.
5. **Activity telemetry still uses GET, but event labels have been privacy-hardened on this review branch.** The client still sends the mobile number, device value, and event batches to the Apps Script endpoint. The updated `index.html` no longer reads visible text, element IDs, titles, placeholders, or field names for click/focus/change labels; it sends fixed UI categories instead. Hash-change events now send the fixed value `route_change` rather than the URL fragment. This reduces accidental content collection but does not fix GET transport or verify server-side authorization/retention.

## Confirmed backend findings (complete Code.gs supplied by the owner)

The owner confirmed that the supplied Apps Script code is the entire `Code.gs`; no additional `doPost`, signup, or activity-log handlers exist in that file. The latest supplied version declares `const K_B64` and returns `K_B64`; the earlier reported `K` / `K_B64` mismatch does **not** apply to this version and is withdrawn.

1. **PINs are stored and compared as plaintext.** The code reads the PIN directly from the users sheet and compares it with the submitted PIN. No salted password hash is present.
2. **Login credentials are accepted through GET query parameters.** The mobile number, PIN, and device value are read from `e.parameter`, exposing credentials to URL logging and diagnostics.
3. **The code has a five-attempt counter but no visible recovery workflow.** After the threshold, the account remains locked until the sheet value is manually changed/reset; no expiry or admin reset function is included in this file.
4. **No signup or activity-log server handler exists in this complete file.** The frontend calls signup and activity-log actions, but this Apps Script file only defines `doGet` for login. Those frontend operations cannot be considered implemented by this backend.
5. **Device binding is not strong authentication.** The device value is supplied by the client and can be imitated or altered.
6. **The app key is returned to the authenticated browser.** Treat it as available to an authenticated client, not as a permanent secret.

## Required remediation (coordinated changes)

1. Keep the existing `K_B64` value unchanged unless the encrypted application payload is deliberately re-encrypted and verified with a matching replacement key.
2. Add a server-side POST API for authentication, signup, and activity logging; migrate the frontend and backend together. Do not remove the existing GET flow until the replacement is tested against the active deployment.
3. Replace plaintext PIN storage with salted password verifiers using a suitable password-hashing approach. Never store or log raw PINs.
4. Remove persistent PIN storage and automatic login based on a saved PIN. Design and test offline access separately so it does not silently bypass server-side revocation.
5. Replace browser fingerprinting as an authorization factor with revocable device registration/session controls.
6. Add server-side rate limiting, lockout expiry/admin reset, generic authentication errors, and audit logging that never records PINs, session tokens, or full credential URLs.
7. Set no-store behavior for authentication responses and ensure the Service Worker never caches API/auth traffic.
8. Test approved, blocked, pending, wrong-PIN, locked, changed-device, revoked-session, signup, logging, online, and offline cases before deployment.

## Deployment safety

- The changes in this review branch are not live until the pull request is reviewed and merged.
- Do not rotate the embedded app key by itself. The encrypted app payload and its key must be updated as a coordinated change; a client-delivered key is not a substitute for server-side authorization.
- Do not deploy a frontend-only POST migration: it requires matching Apps Script POST handling and end-to-end testing.
- The complete Code.gs supplied by the owner is sufficient to confirm the findings above, but it is not safe to deploy an authentication rewrite without first verifying the exact active deployment configuration and the encrypted app payload/key relationship.


## Telemetry patch status

The privacy-safe event-label change is now integrated into `index.html` on this review branch. It replaces text-derived labels with fixed UI categories and replaces the raw URL fragment with `route_change`. The companion `security/telemetry-safe-patch.js` is retained as a reference snippet only; the runtime uses the implementation in `index.html`.

This change has not been deployed to the live site. GET-based telemetry transport and the missing activity-log handler in the supplied Apps Script remain unresolved.

## PIN storage remediation status

The review-branch `index.html` no longer writes the entered PIN to `dbk_p`, no longer reads a saved PIN for automatic login, and clears any legacy stored PIN when the page starts. The registered mobile number may still be prefilled. This is a frontend change only; it does not change the Apps Script GET login protocol or remove the separate encrypted offline session cache. It has not been deployed to the live site.


## Coordinated POST login cutover

A review-only implementation plan is now in `security/POST-CUTOVER-PLAN.md`. It records why the backend and frontend must be switched together, why PIN hash migration cannot precede removal of the current plaintext GET handler, the Apps Script POST response/CORS test requirement, and the deployment/rollback checks. No production Apps Script deployment or live configuration was changed.
