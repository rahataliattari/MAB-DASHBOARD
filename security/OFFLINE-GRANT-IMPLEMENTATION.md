# Offline Grant v1 — implementation candidate

## Work completed in this branch
- Added an isolated Apps Script RSA-SHA256 signer helper to `secure-post-backend-candidate.gs`.
- Added `offline-grant-client.js`, a browser WebCrypto verifier using RSASSA-PKCS1-v1_5 with SHA-256.
- The signer creates a pseudonymous subject (HMAC-SHA256 with a separate pepper), binds the grant to the supplied installation identifier, sets a hard 72-hour maximum, includes a key version and unique grant ID, and signs the exact UTF-8 JSON string.
- The verifier checks the signature before parsing, rejects unknown key versions, malformed/oversized grants, altered claims, wrong device/subject, expiry, future issue times, grants longer than 72 hours, and detectable local clock rollback.

## Important integration blockers
1. The signer is deliberately not called by `doPost/login` yet.
2. The current frontend still expects legacy `res.k` to decrypt/open the packaged application. A signed authorization grant does not contain that decryption key and must not be treated as a replacement for it. The candidate POST backend currently returns no `k`, so the frontend and backend are not yet a working pair.
3. The frontend still performs login by GET with credentials in the URL; the POST candidate is not yet connected to it.
4. A client-supplied/fingerprinted device ID is a soft binding only. It is not hardware-backed; copied browser storage may copy the identifier and grant.
5. Offline revocation cannot take effect until the client reconnects. Clock rollback detection based on local state is best-effort only.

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
