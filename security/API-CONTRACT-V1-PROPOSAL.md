# API Contract v1 — Proposal for Review

Status: proposed interface specification only. This file does not implement or deploy endpoints. It is based on the current frontend expectations and the supplied Apps Script source. All browser/CORS behavior remains untested.

## 1. Transport

- One Apps Script web-app URL; all operations use POST.
- Request content type: `application/x-www-form-urlencoded`.
- Form fields: `v=1`, `a=<action>`, and `payload=<JSON string>`.
- Never put PINs, session tokens, grant data, or personal details in the URL/query string.
- The form-urlencoded content type is chosen to avoid a JSON-content-type CORS preflight in browsers; this does not guarantee that Apps Script responses will be readable cross-origin. Verify actual CORS behavior from the deployed test web app and the real GitHub Pages origin.
- GET must not perform authentication, registration, logging, or state changes.

## 2. Common response envelope

All actions return JSON using a stable envelope: `{v:1, ok:true, data:{}, error:null}`. Failures use `{v:1, ok:false, data:null, error:{code:"AUTH_FAILED", message:"..."}}`.

- Client logic branches on stable error codes, not translated text.
- Authentication failures must not reveal whether the mobile number exists, the PIN was wrong, or the account is blocked.
- Never return stack traces, spreadsheet contents, PIN hashes, pepper values, signing keys, or internal exception text.

## 3. Proposed actions

### login
Request: `mobile`, `pin` (string, preserving leading zeroes), `deviceId` (client-supplied installation identifier, not strong device proof).

Success data: short-lived server-issued `sessionToken`; optional signed `offlineGrant` only after separate approval. Never return a long-lived shared secret or private signing key.

### signup
Request: `name`, `mobile`, `pin`, `deviceId`, `termsVersion`.

Success data: server-defined account status such as `pending_approval`, aligned with the real approval workflow. Registration capacity, approval authority, duplicate handling, and terms version are unresolved business rules; do not guess them.

### activity
Request: authenticated `sessionToken` and a bounded batch of allowlisted events. Never include PINs, credentials, grant secrets, free-form page content, or raw server errors. Backend must enforce event allowlist, payload/event limits, and retention; exact limits need owner approval.

### offline_grant
Request: authenticated `sessionToken` and installation identifier.

Success data: signed, time-bounded `grant` and `keyVersion`. Signing private key remains server-side; client verifies with matching public key. Grant lifetime, key rotation, revocation semantics, and maximum offline duration require final approval and tests. Current planning preference is a proposed maximum of three days, not an implemented guarantee.

## 4. Proposed error codes

| Code | Meaning |
|---|---|
| `BAD_REQUEST` | Malformed or invalid request |
| `UNSUPPORTED_VERSION` | API version unsupported |
| `AUTH_FAILED` | Login not accepted; generic public response |
| `RATE_LIMITED` | Temporary throttling or lockout |
| `SESSION_INVALID` | Session missing, expired, or invalid |
| `DEVICE_MISMATCH` | Installation binding check failed |
| `SIGNUP_UNAVAILABLE` | Registration unavailable under approved rules |
| `SERVER_ERROR` | Unexpected server failure; details private |

This list is a proposal and must be aligned with support and lockout policy before coding.

## 5. Security requirements

- Validate all fields/types server-side; client validation is usability only.
- Normalize mobile numbers consistently and reject duplicate normalized identities.
- Treat PINs as strings; never log raw PINs.
- Use a reviewed PIN-hashing approach and benchmark it in Apps Script before migration.
- Keep pepper/signing secrets in server-side Script Properties; never return them to the client.
- Apply abuse controls without trivial permanent account lockout.
- Require authenticated sessions for activity upload and grant issuance.
- Restrict event data, request size, event count, spreadsheet writes, and operational log access.
- Use generic public errors and private, masked logs.
- Version the API and coordinate frontend/backend release as one cutover.

## 6. Compatibility and release gates

- Current frontend uses GET for login, signup, and activity. It must be updated before a POST backend can replace the current backend.
- Supplied secure POST candidate currently implements login only. Signup, activity, session issuance, and signed offline grants are not complete.
- Current frontend expects `k` and `grace`; this proposal replaces that legacy response with a session and optional signed grant. This is a breaking change requiring coordinated implementation.
- Test against a separate Apps Script deployment and copied spreadsheet first.
- Verify response readability from the real GitHub Pages origin on Android Chrome and Edge.
- Do not merge, deploy, migrate, or change the live app until mandatory tests pass and the owner explicitly approves.

## 7. Decisions still required

- Exact mobile-number and PIN policy, including legacy-account compatibility.
- Signup approval/capacity rules and support ownership.
- Session lifetime, renewal, and revocation behavior.
- Activity event allowlist, limits, and retention.
- Offline grant duration, revocation behavior, and key rotation.
- Account lockout recovery and anti-abuse approach.

## 8. Verification status

- Contract proposal documented: yes.
- Backend implementation: no.
- Frontend implementation: no.
- Apps Script runtime test: not run.
- Android browser/CORS test: not run.
- Production deployment: not authorized.
