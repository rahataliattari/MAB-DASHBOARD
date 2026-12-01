# PIN Migration Preflight — Read-Only Validation Plan

## Status
Planning document only. No spreadsheet has been read, modified, migrated, or tested. Do not run a migration from this document.

## Purpose
Before converting plaintext PIN cells to password verifiers, identify data conditions that could lock out users or cause the wrong account to be changed. Run this preflight against a protected copy of the spreadsheet first.

## Phase 1 — protect and identify
1. Confirm the exact active Apps Script project and spreadsheet ID with the owner.
2. Make a protected backup of the spreadsheet and current Apps Script source.
3. Create a separate test spreadsheet populated only with synthetic accounts.
4. Record the backup timestamp and row count. Do not export or circulate raw PIN values.
5. Confirm the user sheet and column mapping: A mobile, B name, C PIN, D status, E device, F last login, G failed attempts.

## Phase 2 — read-only checks
Generate a report containing counts and row numbers only; never include raw PINs, full mobile numbers, hashes, or peppers.

- Blank mobile values.
- Mobile values that do not match the approved Pakistani format 03 followed by 9 digits.
- Duplicate mobile values after the same normalization rule used by login.
- Blank PIN values.
- PIN values outside the currently documented frontend policy (4–8 numeric digits).
- Cells already beginning with the candidate hash marker v2$.
- Rows with unexpected status values.
- Duplicate normalized device assignments, where relevant to the approved device policy.
- Rows containing formulas or unexpected data types in columns A:G.
- Empty rows inside the active data range.

## Critical compatibility decision
The existing production login accepts PIN text as stored; the frontend signup policy is documented as 4–8 digits, but existing accounts may have been created under older rules. Do not force a 4–8 digit rule on existing users until the owner confirms whether any legitimate legacy PINs fall outside it.

Likewise, do not change mobile normalization until the preflight report confirms the exact stored formats in the protected copy. If legacy records use a different format, define a safe normalization/mapping rule and resolve collisions before migration.

## Phase 3 — migration simulation on test copy
1. Use synthetic users representing valid 4-, 6-, and 8-digit PINs, including leading zeroes.
2. Include malformed mobile values, duplicate normalized mobile values, blank PINs, and already-hashed rows.
3. Confirm the preflight report flags every invalid/ambiguous row without modifying it.
4. Confirm the migration routine skips or blocks flagged rows according to an approved policy.
5. Run bounded batches and reconcile: eligible rows = converted rows + previously converted rows, with no unexplained remainder.
6. Confirm migrated users can authenticate with the original PIN and that incorrect PINs fail.
7. Confirm a repeated migration run does not re-hash already migrated values.
8. Confirm no report, log, or exception contains raw PINs, peppers, full hashes, or full mobile numbers.

## Phase 4 — release gate
Do not migrate production until all of the following are true:
- A protected backup is verified and recoverable.
- Duplicate normalized mobiles are resolved.
- Legacy PIN compatibility is decided and tested.
- Every unexpected row has an explicit resolution.
- Test-copy migration and login tests pass.
- A rollback/recovery procedure is documented.
- The owner explicitly authorizes the production migration.

## Result
Not run. This document specifies a read-only preflight and synthetic test procedure; it is not evidence that the data has been validated or migrated.
