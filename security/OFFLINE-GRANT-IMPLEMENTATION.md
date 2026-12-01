# Offline Grant v1 — implementation candidate

## Work completed in this branch
- Added an isolated Apps Script RSA-SHA256 signer helper to `secure-post-backend-candidate.gs`.
- Added `offline-grant-client.js`, a browser WebCrypto verifier using RSASSA-PKCS1-v1_5 with SHA-256.
- The signer creates a pseudonymous subject (HMAC-SHA256 with a separate pepper), binds the grant to the supplied installation identifier, sets a hard 72-hour maximum, includes a key version and unique grant ID, and signs the exact UTF-8 JSON string.
- The verifier checks the signature before parsing, rejects unknown key versions, malformed/oversized grants, altered claims, wrong device/subject, expiry, future issue times, grants longer than 72 hours, and detectable local clock rollback.

## Backend login response integration (review candidate)
- Successful POST login attempts to call the Offline Grant signer only after PIN, approval, and device checks have passed.
- The response retains the legacy `ok`, `k`, and `grace` fields and adds `offlineGrant` plus `offlineGrantStatus`.
- If test signing properties are absent or signing fails, online login can still succeed but returns `offlineGrant: null` and `offlineGrantStatus: "unavailable"`. The client must never interpret that response as offline authorization.
- This is candidate code only. No Apps Script runtime call has been made, and no grant has yet been issued or cryptographically verified end-to-end.

## Browser session adapter added
- Added `security/offline-grant-runtime.js` as a small adapter over the signature verifier.
- `MABOfflineSession.accept(grant, options)` verifies a newly received grant before storing it.
- `MABOfflineSession.check(options)` re-verifies the stored grant on each offline authorization check and updates a best-effort last-seen timestamp.
- `MABOfflineSession.clear()` removes the stored grant and timestamp.
- Both helpers fail closed if the verifier, device context, key, signature, or browser storage is unavailable.
- Browser storage is user-controlled and copyable. The adapter does not provide hardware-backed protection and is not yet wired into the existing app's `offline()` / `go()` functions.

## Important integration blockers
1. The `doPost/login` handler now attempts to call the signer after successful PIN, approval, and device checks. This call is conditional on the three signer Script Properties being configured; a signing error is caught and the response explicitly reports `offlineGrantStatus: unavailable`.
2. The current frontend still expects legacy `res.k` to decrypt/open the packaged application. A signed authorization grant does not contain that decryption key and must not be treated as a replacement for it. The candidate POST backend now returns `k` from the `MAB_APP_DECRYPTION_KEY_B64` Script Property after successful authentication, but the frontend is still GET-based, so the frontend and backend are not yet a working pair.
3. The frontend still performs login by GET with credentials in the URL; the POST candidate is not yet connected to it.
4. A client-supplied/fingerprinted device ID is a soft binding only. It is not hardware-backed; copied browser storage may copy the identifier and grant.
5. Offline revocation cannot take effect until the client reconnects. Clock rollback detection based on local state is best-effort only.

## Legacy application decryption-key compatibility
The POST login candidate now preserves the legacy `res.k` response contract:
- Set Script Property `MAB_APP_DECRYPTION_KEY_B64` to the existing 32-byte secretbox key that was previously held in `K_B64`.
- The candidate validates standard Base64 and requires exactly 32 decoded bytes.
- The key is returned as `k` only after successful POST authentication, alongside `grace`.
- This key is required by the existing encrypted app bundle; it is separate from the signed Offline Grant.
- Because the browser must receive this key to decrypt the app, it cannot be treated as a secret from an authorized user or as DRM. Keep it out of HTML, Git, logs, and public documentation.
- The value supplied in the chat was redacted, so no production key was copied or committed. The Script Property must be configured only in an isolated test deployment after verifying the original key from the owner's Apps Script project.

## Required Script Properties for an isolated test deployment
- `MAB_OFFLINE_PRIVATE_KEY_PEM`: disposable RSA private key in PKCS#8 PEM format.
- `MAB_OFFLINE_KEY_VERSION`: e.g. `test-1`.
- `MAB_OFFLINE_SUBJECT_PEPPER`: independent random secret of at least 32 characters.

The matching public key must be exported as SPKI DER and Base64-encoded for the browser verifier's `publicKeys` map. Never commit a private key, pepper, production key, or test secret. Do not reuse a test key in production.

## Verification status
- Apps Script RSA-SHA256 API confirmed in Google's official Utilities documentation.
- Backend and browser-verifier JavaScript syntax checks passed after fetching the committed files.
- Apps Script signing has not been executed because no disposable Apps Script deployment/key is connected here.
- Browser WebCrypto interoperability and Android Chrome/Edge tests have not been run.
- No frontend integration, spreadsheet mutation, merge, or production deployment performed.


## Isolated frontend POST client added
- Added `security/post-login-client.js`. It sends credentials only in an HTTPS POST body, never in a URL, and never falls back to GET or the legacy `config.server` value.
- It requires the caller to explicitly provide the isolated test endpoint, mobile, PIN, device ID, and public-key map.
- It preserves the existing application-key response contract and reports `offlineGrantStored` separately; a successful online login without a verified grant is not treated as offline-authorized.
- This file is not loaded by the live frontend. The main `index.html`, `config.json`, and production Apps Script endpoint have not been changed.
- Remaining blockers: test deployment URL, disposable RSA key pair and Script Properties, Apps Script runtime execution, CORS/browser response readability, then Android browser verification. Only after these pass can a separate frontend integration patch be safely proposed.

## Frontend cutover blocker confirmed (2026-12-01)
- The current branch `config.json` contains only `server`, and that value is an existing Google Apps Script `/exec` endpoint.
- The frontend `go(n,p)` currently sends credentials by GET to that configured endpoint.
- Changing `go(n,p)` directly to POST would send the new request to the currently configured endpoint, not to a verified isolated test deployment. The owner has not supplied an isolated POST deployment URL, and production must not be modified.
- Therefore the frontend cutover is intentionally blocked until a separate test Apps Script deployment URL is supplied and configured as a distinct endpoint (for example `postServer`). Do not silently repoint `server`, and do not add a GET fallback for PIN authentication.
- The existing `res.k` handling and encrypted bundle launch must remain intact after a successful POST response. No frontend change or live endpoint request was made in this step.
