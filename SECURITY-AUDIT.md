# MAB Dashboard Security Audit

Status: findings documented; remediation is not complete. This file is part of the review branch only and does not change the live site or Apps Script deployment.

## Confirmed findings

### Frontend (uploaded `index.html`)

1. **Login credentials are sent in URL query parameters.** The login request sends the mobile number, PIN, device value, and timestamp in a GET URL. URLs can be retained in browser/network logs and intermediary diagnostics.
2. **The PIN is persisted in browser LocalStorage.** The key `dbk_p` is written after successful login and read again for automatic login. LocalStorage is readable by scripts running on the same origin and by anyone with access to the unlocked browser profile.
3. **The device binding value is generated in the browser.** It is derived from browser/device characteristics and sent by the client. It should not be treated as strong proof that the request comes from an approved physical device.
4. **The offline key is stored client-side.** The cached app key is encrypted using a value derived in client-side JavaScript. This can discourage casual inspection but cannot protect the app from a determined user who can inspect or modify the client.
5. **Activity telemetry is sent through a GET request.** The client sends activity labels and event batches to the Apps Script endpoint. The server-side authorization and retention rules for this endpoint must be checked.

## Backend findings from the Apps Script excerpt supplied for review

1. The visible code compares the entered PIN against the PIN value read from the users sheet; the excerpt does not show salted password hashing.
2. Failed attempts are counted and requests are rejected after the configured threshold. The excerpt does not show an administrator unlock/reset workflow or a time-based lockout expiry.
3. The excerpt implements login in `doGet`. It does not include the signup or activity-log handlers that the frontend calls, so those handlers and their access checks remain unverified.
4. The excerpt returns the app key after successful authentication. Treat that key as available to an authenticated client, not as a permanent secret.

## Required remediation (must be implemented together)

1. Add a server-side `doPost` authentication endpoint and migrate login, signup, and activity-log submissions away from query-string credentials. Do not remove the existing GET flow until the new flow is tested against the active deployment.
2. Store PIN verifiers using a per-user random salt and a suitable password-hashing scheme. Never store or log the raw PIN.
3. Remove persistent PIN storage and automatic login based on a saved PIN. Require the user to enter the PIN again; design and test offline access separately so it does not silently bypass server-side revocation.
4. Replace browser fingerprinting as an authorization factor with a revocable device registration/session design. A client-generated device ID alone is not authentication.
5. Add server-side rate limiting, lockout expiry/admin reset, generic authentication errors, and audit logging that never records PINs, session tokens, or full credential URLs.
6. Set no-store behavior for authentication responses and ensure the Service Worker never caches API/auth traffic.
7. Add tests for approved, blocked, pending, wrong-PIN, locked, changed-device, revoked-session, signup, logging, online, and offline cases before deployment.

## Deployment safety

- The changes in this review branch are not live until the pull request is reviewed and merged.
- Do not rotate the embedded app key by itself. The encrypted app payload and its key must be updated as a coordinated change, and a client-delivered key is not a substitute for server-side authorization.
- Do not deploy a frontend-only POST migration: it requires matching Apps Script `doPost` handling and end-to-end testing.
- The currently available Apps Script excerpt is not sufficient to safely replace the active backend. The complete, exact source of the active deployment must be verified before backend edits.
