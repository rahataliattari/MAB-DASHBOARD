# Frontend / Backend API Compatibility Matrix

Status: static contract review of the current frontend and secure POST review candidate. The candidate now includes POST login and pending signup. No live requests, Apps Script deployment, or browser integration tests have been performed.

## 1. Current contract comparison

| Feature | Current frontend expectation | Supplied current Code.gs | Secure POST candidate | Status |
|---|---|---|---|---|
| Login transport | GET query parameters: n, p, d, t | doGet reads n, p, d; t is not used | POST body; GET is rejected | Breaking mismatch; coordinated cutover required |
| Login success | Expects ok=true, k, grace | Returns ok, k, grace | Returns ok, k, grace from Script Property `MAB_APP_DECRYPTION_KEY_B64` after successful POST authentication | Response fields are statically aligned; endpoint/runtime/CORS and key-property tests remain blocking |
| Login failure | Handles generic result codes | nf, pin, dev, lock | Generic failure response | Frontend mapping must be reviewed |
| Signup | POST form body action=signup with nm, n, p, d | No signup handler in supplied complete Code.gs | POST body action=signup with nm, n, p; creates Pending account | Static request/response contract aligned; live CORS/runtime test still required |
| Activity logging | GET action a=log with n, d, ev; frontend uses no-cors/keepalive | No activity-log handler in supplied complete Code.gs | Not implemented | Missing server endpoint |
| Offline access | Depends on returned k and grace | Returns K_B64 and grace | Does not return K_B64 | Design and integration blocker |

## 2. Required decisions before implementation

- Define one versioned API contract shared by frontend and backend.
- Signup policy is set to Pending until manual admin approval; verify exact status Script Properties and test registration capacity/abuse controls before production.
- Define an activity-log schema, retention policy, access restrictions, and privacy notice before adding a write endpoint.
- The candidate still returns the legacy app-decryption key `k` for compatibility; treat it as client-visible, not secret/DRM. Signed offline-grant integration remains separate and requires end-to-end tests.
- Define generic client-facing errors that do not disclose whether a mobile number exists or which credential failed.
- Decide the lockout recovery and abuse-prevention policy, including protection against attackers deliberately locking another user's account.

## 3. Required integration tests

Run only on a separate test deployment and test spreadsheet first.

1. Login with valid credentials over POST from the actual GitHub Pages origin.
2. Confirm browser JavaScript can read the Apps Script response; verify preflight/CORS behavior in Android Chrome and Edge.
3. Confirm invalid credentials, blocked account, device mismatch, and lockout responses map to safe frontend messages.
4. Complete a new POST signup and approval flow end-to-end, including duplicate and capacity-limit cases. Frontend now sends POST; candidate duplicate responses are generic to reduce account enumeration.
5. Submit an activity batch and verify authorized storage, bounded payload size, and absence of PIN or secrets.
6. Verify offline grant issuance, signature validation, expiry, reconnect revalidation, and failure handling.
7. Verify legacy clients cannot silently use an incompatible backend version.

## 4. Cutover rule

Do not replace the current backend with the secure POST candidate as a standalone action. The candidate is not a drop-in replacement: the transport differs, the success response differs, and signup/activity endpoints are absent. Frontend and backend must be released as one tested, compatible change with a documented rollback path.

## 5. Current disposition

- Static comparison: documented.
- Live endpoint verification: not run.
- Apps Script runtime test: not run.
- Android Chrome/Edge integration: not run.
- Production cutover: not authorized.
