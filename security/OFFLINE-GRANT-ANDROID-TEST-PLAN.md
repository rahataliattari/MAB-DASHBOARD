# MAB Offline Grant — Android Compatibility & Security Test Plan

## Status and scope
Implementation candidate now exists in this branch: an isolated Apps Script RSA-SHA256 signer helper and a browser WebCrypto verifier. They are not connected to login and have not been executed against Apps Script or Android browsers. No keys, endpoints, frontend behavior, or production data have been changed. The owner selected convenience-mode offline access with a proposed maximum grace of 3 days; this plan does not authorize deployment.

Test only with a separate Apps Script deployment, a copied test spreadsheet, and disposable test accounts. Never use production PINs, production signing keys, or real user records.

## Proposed cryptographic interoperability test
Evaluate RSA-2048 with RSASSA-PKCS1-v1_5 and SHA-256 as the first compatibility candidate:
- Apps Script signs a fixed UTF-8 byte sequence using a test-only private key.
- Android Chrome/Edge imports the matching SPKI public key with Web Crypto and verifies the signature.
- Also verify the inverse direction only if it is needed; production should normally sign on the server and verify in the browser.
- Confirm the exact Apps Script API and key format in a test deployment. Do not assume API availability or PEM parsing behavior.
- If either side cannot produce matching signatures, stop and evaluate another standard algorithm; do not invent a custom signature scheme.

### Fixed test payload
Use this exact UTF-8 JSON string for the first interoperability test (no whitespace or trailing newline):
`{"v":1,"sub":"test-user-001","device":"install-001","iat":1796155200,"exp":1796414400,"keyVersion":"test-1","jti":"grant-test-0001"}`

The server and client must sign/verify the exact same byte sequence. Do not parse and re-serialize JSON before verification. Record the payload byte length, public-key fingerprint, signature encoding, and verification result in the test report. Test keys must be disposable and must never be reused in production.

## Android browser matrix
Run each case on the actual target phone using current stable Android Chrome and Edge:
1. Import the test public key and verify a valid server signature.
2. Change one payload character; verification must fail.
3. Change one signature byte; verification must fail.
4. Use an unknown key version; reject and require online revalidation.
5. Test missing, malformed, truncated, and oversized grant fields; reject safely.
6. Test browser restart and device restart; a valid unexpired grant should behave consistently.
7. Clear site data; offline access should fail closed and require online login.
8. Change browser profile or use a second browser; do not silently treat it as the same installation.
9. Copy site storage to a second test browser/device; record whether it is detected locally and on next server connection. Do not claim storage-copy resistance.
10. Reconnect after server-side revocation; access must be denied after successful revalidation.

## Expiry and clock tests
- Normal case: grant expires exactly 72 hours after server-issued `iat`; reject at or after `exp`.
- Device clock moved forward: fail closed or require online revalidation; never extend expiry.
- Device clock moved backward: compare with a locally stored last-seen time and require online revalidation if time moves backward materially. This is only a tamper signal: local storage and device time are user-controlled, so it is not a cryptographic guarantee.
- App/browser remains open across expiry: re-check expiry when resuming and before each protected offline operation.
- No trusted time / corrupt time state: require online revalidation.

The 3-day value is a proposed maximum, not permission to extend grace from repeated app opens. Online revalidation must issue a fresh grant only after server authorization.

## Server and revocation tests
- Correct user, device, key version, and unexpired grant: accept.
- Revoked user or grant: deny on next successful online connection.
- Expired grant: deny and require login.
- Replayed grant on another installation: record the behavior; installation IDs are not hardware-backed and copied storage may reproduce them.
- Server outage: allow only within the remaining signed grace period; never create or renew a grant offline.
- Malformed request, repeated request, and concurrent login: no duplicate or unintended grants.
- Private signing key is available only to the server-side signer; it must never appear in HTML, JavaScript, LocalStorage, API responses, or logs.
- Client contains only public verification material. PIN, PIN hash, pepper, and private key must never be included in a grant.

## Acceptance gates before production integration
All must pass before a production implementation is proposed:
- Cross-runtime signature test passes with documented fixed test vectors.
- Android Chrome and Edge both verify correctly.
- Expiry, clock rollback, restart, cleared storage, copied storage, and reconnect/revocation cases are recorded.
- Server-side revocation applies on reconnect; limitations during offline periods are disclosed.
- Private-key storage and rotation procedure is reviewed.
- Rollback plan restores the prior frontend/backend pair without mixing incompatible session formats.
- Separate security review confirms no PIN or secret is exposed.

## Explicit limitations
A browser-only offline grant cannot provide instant revocation while disconnected, hardware-backed device identity, protection against a determined user copying browser storage, or secrecy for code/keys delivered to the browser. If those guarantees become mandatory, protected content must require online access.

## Current outcome
- Apps Script signer helper added to the review candidate; not yet executed.
- Browser verifier added; JavaScript syntax check passed, but cryptographic interoperability tests have not run.
- Signer is not wired into login; frontend still requires legacy `res.k` to decrypt the application bundle.
- Android Chrome/Edge tests, Apps Script test deployment, expiry/clock tests, and revocation tests remain outstanding.
- The live MAB app and active Apps Script deployment remain untouched.
