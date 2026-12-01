# Backend Candidate — Static Review Findings

## Status
Static source review only. No Apps Script execution, spreadsheet mutation, browser POST test, or deployment test has been performed. This candidate remains review-only.

## Findings

### B1 — Resolved in review candidate: PIN length policy
- Signup, login, and legacy PIN preflight now consistently require numeric PINs of 4–8 digits.
- The login validator was narrowed from 4–12 to 4–8 in commit 0339821.
- Static syntax validation passed. Runtime behavior still requires Apps Script tests.

### B2 — Resolved in review candidate: server-side mobile validation
- The candidate accepts only documented Pakistani mobile forms: 03XXXXXXXXX, 3XXXXXXXXX, and 923XXXXXXXXX, with optional common separators.
- It rejects alphabetic/injected characters and does not accept arbitrary trailing ten digits.
- This was verified by static inspection; runtime test vectors are still required.

### B3 — PIN migration does not validate legacy cell contents
- The migration hashes every non-empty value in column C unless it already starts with v2$.
- It does not confirm the row is a valid user row or that the old value matches the approved legacy PIN format.
- A malformed or unintended value could therefore be converted into a hash and become unusable as a PIN.
- Required: create a pre-migration validation report on a spreadsheet copy, flag unexpected values for manual resolution, then migrate only validated rows. Keep a row-level reconciliation report without recording raw PINs.

### B4 — Duplicate mobile rows are not detected
- Login stops at the first row matching the normalized mobile number.
- Migration processes rows independently and does not report duplicate normalized mobile numbers.
- Required: run a duplicate-mobile audit before migration and block cutover until duplicates are resolved.

### B5 — Lockout policy remains a release blocker
- Five failures create a persistent lock until a trusted editor manually runs the unlock function.
- The candidate does not implement a timed cooldown.
- Required: owner must approve either a timed lock or a documented identity-verified manual recovery process, and test it on a separate spreadsheet.

### B6 — Request parser needs explicit malformed-input tests
- Invalid percent-encoding is caught by the outer handler and becomes a generic server response, but no test has demonstrated that malformed or oversized bodies leave the spreadsheet unchanged.
- Required: run the parser test vectors and confirm no sheet writes occur for malformed, duplicate-key, missing-field, and oversized-body requests.

## Required before this candidate can be considered deployable
1. Complete runtime test vectors for the statically resolved B1 and B2 validations.
2. Build and run a duplicate-mobile and legacy-PIN validation report against a protected test copy.
3. Test migration in bounded batches and reconcile every row.
4. Approve and test the lockout recovery policy.
5. Benchmark the KDF and script-lock queue under realistic concurrent logins.
6. Verify POST JSON readability from the actual GitHub Pages origin on Android Chrome and Edge.
7. Complete signup, activity logging, offline-grant, integration, rollback, and independent review gates.

## Result
The candidate is not approved for deployment. These findings are additional to the risks already listed in SECURITY-AUDIT.md and the cutover checklist.
