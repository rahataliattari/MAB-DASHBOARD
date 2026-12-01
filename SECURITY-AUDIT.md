# MAB Dashboard Security Audit

Status: confirmed findings documented; backend remediation is not complete. This file is on the review branch only and does not change the live site or Apps Script deployment.

## Confirmed frontend findings (uploaded `index (1).html`)

1. **Login credentials are sent in URL query parameters.** The login request sends the mobile number, PIN, device value, and timestamp in a GET URL. URLs can be retained in browser/network logs and intermediary diagnostics.
2. **The PIN is persisted in browser LocalStorage.** The key `dbk_p` is written after successful login and read again for automatic login. LocalStorage is readable by scripts running on the same origin and by anyone with access to the unlocked browser profile.
3. **The device binding value is generated in the browser.** It is derived from browser/device characteristics and sent by the client. It should not be treated as strong proof that the request comes from an approved physical device.
4. **The offline key is stored client-side.** The cached app key is encrypted using a value derived in client-side JavaScript. This can discourage casual inspection but cannot protect the app from a determined user who can inspect or modify the client.
5. **Activity telemetry is sent through a GET request.** The client sends the mobile number, device value, and event batches to the Apps Script endpoint. In the click logger, the label is taken from the nearest button/link/container and may include up to 60 characters of that element's visible text (`innerText`). Depending on the clicked UI element, this could unintentionally include shop or report data. The server-side authorization and retention rules for this endpoint must be checked; event logging should use an explicit allowlist of non-sensitive event codes, not arbitrary visible text.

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


## Prepared telemetry privacy patch (not yet integrated)

A review-only snippet has been added at `security/telemetry-safe-patch.js`. It replaces activity labels derived from `innerText`, element IDs, titles, placeholders, or field names with fixed event categories (`button`, `link`, `form_control`, etc.) and replaces the raw URL fragment with the fixed value `route_change`.

The uploaded HTML was checked against this replacement locally. The patch is deliberately a separate file and is **not loaded by `index.html` yet**, so it does not change runtime behavior. Integration must be done in the main HTML and tested before merge/deployment. This patch also does not solve the remaining GET-based transport or missing server-side activity-log handler.
