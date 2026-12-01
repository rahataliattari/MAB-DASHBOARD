# Security Release Rollback and Recovery Plan

Status: planning document only. No production change, deployment, migration, or rollback has been performed.

## 1. Release rule

- Keep PR #1 open, in Draft, and unmerged until every mandatory Go/No-Go gate is evidenced.
- Do not publish the review branch to GitHub Pages.
- Do not deploy the backend candidate or run PIN migration without explicit authorization, a verified spreadsheet backup, and the required Script Properties.
- A rollback plan is not permission to perform a release or rollback.

## 2. GitHub Pages / frontend recovery

Before any future release:
1. Record the production commit SHA currently served by GitHub Pages.
2. Save a copy of the current production files and note the Pages source/branch and build settings.
3. Record the exact release commit SHA and a short list of changed files.
4. Confirm a tested recovery commit is available.

If a future release causes a regression:
1. Stop further releases and preserve browser console/network evidence.
2. Identify the last known-good production commit SHA.
3. Prefer a reviewed revert commit for the faulty release commit(s), rather than force-pushing or rewriting shared history.
4. Publish only after confirming the revert targets the intended production branch and reviewing the resulting diff.
5. Verify the production URL on Android Chrome and Edge, including login, signup, online/offline behavior, and service-worker update behavior.

Never assume that reverting frontend files also reverses server-side changes or clears service-worker caches on every device.

## 3. Apps Script deployment recovery

Before any future backend deployment:
1. Save the exact currently deployed Code.gs source and deployment/version identifiers.
2. Create a new Apps Script version; do not overwrite the only known-good deployment record.
3. Record the deployment URL, version, time, and operator.
4. Test the new version against a protected test spreadsheet before production.

If the new backend fails:
1. Use Apps Script deployment management to point the existing web-app deployment back to the last known-good version, where supported; otherwise create a controlled deployment of the known-good version and update the frontend endpoint only through a reviewed change.
2. Confirm the frontend and backend protocols match. The secure POST candidate is not a drop-in replacement for the current GET-based frontend.
3. Test login, lockout handling, signup, activity logging, and Android browser CORS behavior.
4. Keep the failed version and logs for diagnosis; do not delete evidence.

## 4. Spreadsheet backup and restoration

Before any PIN migration or bulk data edit:
1. Make a timestamped copy of the entire spreadsheet.
2. Confirm the copy opens and contains all expected sheets, headers, row counts, and key formulas.
3. Record the original row counts and a reconciliation summary without exposing raw PINs.
4. Restrict access to the backup.

Restoration warning:
- PIN hashing is one-way. A backup is required to recover original values if a migration is defective.
- Do not blindly replace the live spreadsheet with an old backup if registrations, approvals, device bindings, or other legitimate changes occurred after the backup.
- First compare affected rows and reconcile post-backup changes. Restore only with an approved, documented recovery procedure.
- Never export or include raw PINs in logs, screenshots, or audit reports.

## 5. PIN migration failure procedure

- Stop the migration immediately if invalid, duplicate, unexpected, or unrecognized records appear.
- Do not run the next batch until the previous batch has been reconciled.
- Record batch start/end rows, processed count, skipped count, and error count without recording PIN values.
- Do not attempt to reverse hashes by guessing or re-hashing. Reconcile against the protected pre-migration backup.
- Resume only after the cause is understood, the test copy passes, and explicit authorization is given.

## 6. Service worker and client cache recovery

- Record the active service-worker script version and cache names before release.
- If stale or incompatible assets are served, publish a reviewed corrective service-worker update that removes only the identified obsolete caches.
- Test first on a clean Android browser profile and on a profile upgraded from the previous version.
- Do not instruct users to clear all site data as the first response: this may erase locally stored app data.
- Confirm that query-string and cross-origin requests still behave as intended; the current review-branch cache policy has not been runtime-tested.

## 7. Recovery sign-off checklist

- [ ] Last known-good frontend commit SHA recorded
- [ ] Last known-good Apps Script version/deployment recorded
- [ ] Spreadsheet backup verified and access restricted
- [ ] Migration batch reconciliation completed (if applicable)
- [ ] Frontend/backend protocol compatibility confirmed
- [ ] Android Chrome and Edge recovery tests passed
- [ ] Local data and service-worker cache impact assessed
- [ ] Owner explicitly approved the recovery action

## 8. Current status

This document is a recovery plan only. No rollback drill, Apps Script deployment test, spreadsheet restore test, PIN migration, or production release has been performed. PR #1 must remain Open / Draft / Unmerged pending the remaining test evidence and explicit release approval.
