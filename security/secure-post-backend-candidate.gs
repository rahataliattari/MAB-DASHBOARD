/**
 * MAB secure POST backend — REVIEW CANDIDATE ONLY.
 *
 * Do not deploy until the POST response has been proven readable from the
 * actual GitHub Pages origin and the frontend cutover is ready.
 *
 * Spreadsheet columns A:G remain compatible with the current sheet:
 * A mobile, B name, C PIN (plaintext before migration; v2$... after),
 * D status, E device, F last login, G failed attempts.
 *
 * Before running migratePinsToHash():
 * 1) Make a protected copy of the spreadsheet.
 * 2) Set Script Property PIN_PEPPER to a long random secret (32+ random bytes).
 * 3) Verify the backup and user list.
 * 4) Set Script Property MAB_APPROVED_STATUS to the exact approved status
 *    value used in column D (case/whitespace normalized at comparison).
 *    If this property is missing, every login is denied.
 *
 * This review candidate includes POST login and pending-signup handlers.
 * It is not production-ready until frontend/API and runtime tests pass.
 */
const DEF_GRACE = 3;
const MAX_FAILS = 5;
const PIN_HASH_VERSION = 'v2';

function mabSheet_() {
  // Fail closed: backend requests must never create, rename, or clear sheets.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const u = ss.getSheetByName('صارفین');
  const s = ss.getSheetByName('ترتیبات');
  if (!u || !s) {
    throw new Error('Required MAB sheets are missing; refusing to modify the spreadsheet.');
  }
  return {u:u, s:s};
}

function mabNormMobile_(v) {
  const raw = String(v == null ? '' : v).trim();
  // Accept only numeric Pakistan mobile formats; reject letters or injected text.
  if (!/^\+?[\d\s().-]+$/.test(raw)) return '';
  const digits = raw.replace(/\D/g, '');
  if (/^03\d{9}$/.test(digits)) return digits.slice(1);
  if (/^923\d{9}$/.test(digits)) return digits.slice(2);
  if (/^3\d{9}$/.test(digits)) return digits;
  return '';
}

function mabJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function mabConstantTimeEqual_(a, b) {
  a = String(a); b = String(b);
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

// Deliberately iterated HMAC-SHA256 to make offline PIN guessing more costly.
// This is a custom KDF, not a claim of standards-compliant PBKDF2.
// Benchmark on the deployed Apps Script runtime before production use.
const PIN_HASH_ROUNDS = 12000;

function mabPinHash_(pin, salt, pepper) {
  let value = Utilities.computeHmacSha256Signature(
    String(salt) + ':' + String(pin), pepper
  );
  for (let i = 1; i < PIN_HASH_ROUNDS; i++) {
    value = Utilities.computeHmacSha256Signature(value, pepper);
  }
  return Utilities.base64Encode(value);
}

function mabParsePost_(e) {
  const raw = e && e.postData && e.postData.contents
    ? e.postData.contents : '';
  if (!raw || raw.length > 4096) return {};
  // Frontend must send application/x-www-form-urlencoded.
  const out = {};
  raw.split('&').forEach(pair => {
    if (!pair) return;
    const at = pair.indexOf('=');
    const key = decodeURIComponent((at < 0 ? pair : pair.slice(0, at)).replace(/\+/g, ' '));
    const value = decodeURIComponent((at < 0 ? '' : pair.slice(at + 1)).replace(/\+/g, ' '));
    // Reject parameter pollution instead of silently trusting the first value.
    if (Object.prototype.hasOwnProperty.call(out, key)) {
      throw new Error('Duplicate POST parameter.');
    }
    if (['action', 'n', 'p', 'd', 'nm'].indexOf(key) < 0) {
      throw new Error('Unexpected POST parameter.');
    }
    out[key] = value;
  });
  return out;
}

/**
 * Read-only preflight for the PIN migration.
 * Reports spreadsheet row numbers and counts only; never returns raw PINs
 * or full mobile numbers, and does not modify the spreadsheet.
 * Run on a protected test copy first.
 */
/**
 * One-time irreversible PIN migration.
 * Run manually from Apps Script only after backup + PIN_PEPPER setup.
 * Safe to rerun: rows already marked v2$ are skipped.
 * Do not run again after users have changed PINs unless the migration has
 * been reviewed; this routine hashes every non-v2 value as a plaintext PIN.
 */
function migratePinsToHash(startRow, maxRows) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const pepper = PropertiesService.getScriptProperties().getProperty('PIN_PEPPER');
    if (!pepper || pepper.length < 32) {
      throw new Error('Set Script Property PIN_PEPPER to at least 32 characters first.');
    }
    const preflight = auditUsersBeforePinMigration();
    if (!preflight.ok) {
      throw new Error(
        'Migration blocked by read-only preflight. Resolve duplicate mobile groups, ' +
        'invalid mobile rows, invalid PIN rows, and malformed hash rows before retrying.'
      );
    }
    const S = mabSheet_(), u = S.u, last = u.getLastRow();
    if (last < 2) return 'No user rows found.';
    const first = Math.max(2, Number(startRow) || 2);
    const batch = Math.min(25, Math.max(1, Number(maxRows) || 10));
    if (first > last) return 'Migration complete. No remaining rows.';
    const count = Math.min(batch, last - first + 1);
    const range = u.getRange(first, 3, count, 1);
    const values = range.getDisplayValues();
    let converted = 0, skipped = 0, empty = 0;
    const out = values.map(row => {
      const old = String(row[0] || '').trim();
      if (!old) { empty++; return [old]; }
      if (old.indexOf(PIN_HASH_VERSION + '$') === 0) { skipped++; return [old]; }
      const salt = Utilities.getUuid().replace(/-/g, '');
      const hash = mabPinHash_(old, salt, pepper);
      converted++;
      return [PIN_HASH_VERSION + '$' + salt + '$' + hash];
    });
    range.setNumberFormat('@');
    range.setValues(out);
    SpreadsheetApp.flush();
    const next = first + count;
    return 'Batch complete. Rows: ' + first + '-' + (next - 1) +
      '; converted: ' + converted + '; already hashed: ' + skipped +
      '; empty: ' + empty + '; next startRow: ' +
      (next <= last ? next : 'complete') + '.';
  } finally {
    lock.releaseLock();
  }
}

/**
 * POST only. Credentials in URL/query parameters are deliberately ignored.
 * Body: action=login&n=...&p=...&d=...
 */
function mabSignup_(p) {
  const n = mabNormMobile_(p.n);
  const name = String(p.nm || '').trim();
  const pin = String(p.p || '').trim();
  if (!/^[0-9]{10}$/.test(n) || name.length < 2 || name.length > 80 || /[<>\u0000-\u001F\u007F]/.test(name) || !/^[0-9]{4,8}$/.test(pin)) return mabJson_({ok:false,r:'request'});
  const props = PropertiesService.getScriptProperties();
  const pepper = props.getProperty('PIN_PEPPER');
  const pending = String(props.getProperty('MAB_PENDING_STATUS') || '').trim();
  const approved = String(props.getProperty('MAB_APPROVED_STATUS') || '').trim();
  const rejected = String(props.getProperty('MAB_REJECTED_STATUS') || '').trim();
  if (!pepper || pepper.length < 32 || !pending || !approved || !rejected || pending.toLowerCase() === approved.toLowerCase() || pending.toLowerCase() === rejected.toLowerCase() || approved.toLowerCase() === rejected.toLowerCase()) return mabJson_({ok:false,r:'server'});
  const S = mabSheet_(), u = S.u, last = u.getLastRow();
  const rows = last < 2 ? [] : u.getRange(2,1,last-1,1).getDisplayValues();
  // Use the same generic public response for duplicate and invalid signup attempts
  // to avoid revealing whether a mobile number already has an account.
  if (rows.some(r => mabNormMobile_(r[0]) === n)) return mabJson_({ok:false,r:'request'});
  const audit = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('سیکیورٹی لاگ');
  if (!audit || audit.getLastRow() < 1) return mabJson_({ok:false,r:'server'});
  const salt = Utilities.getUuid().replace(/-/g,'') + Utilities.getUuid().replace(/-/g,'');
  const hash = PIN_HASH_VERSION + '$' + salt + '$' + mabPinHash_(pin,salt,pepper);
  audit.appendRow([new Date(),'signup_attempt','******'+n.slice(-4),'pending_review','public_signup']);
  u.appendRow([n,name,hash,pending,'','',0]);
  SpreadsheetApp.flush();
  audit.appendRow([new Date(),'signup_created','******'+n.slice(-4),pending,'public_signup']);
  SpreadsheetApp.flush();
  return mabJson_({ok:true,status:'pending'});
}
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const p = mabParsePost_(e);
    if (!p || !Object.keys(p).length) return mabJson_({ok:false, r:'request'});
    const action = String(p.action || '');
    if (action === 'signup') return mabSignup_(p);
    if (action !== 'login') return mabJson_({ok:false, r:'request'});
    const n = mabNormMobile_(p.n);
    const pin = String(p.p || '').trim();
    const device = String(p.d || '').trim();
    if (!/^3\d{9}$/.test(n) || !/^\d{4,8}$/.test(pin) ||
        !device || device.length > 160) {
      return mabJson_({ok:false, r:'login'});
    }

    const pepper = PropertiesService.getScriptProperties().getProperty('PIN_PEPPER');
    if (!pepper || pepper.length < 32) {
      return mabJson_({ok:false, r:'server'});
    }

    const S = mabSheet_(), u = S.u, last = u.getLastRow();
    if (last < 2) return mabJson_({ok:false, r:'login'});
    const rows = u.getRange(2, 1, last - 1, 7).getDisplayValues();
    let i = -1;
    for (let k = 0; k < rows.length; k++) {
      if (mabNormMobile_(rows[k][0]) === n) { i = k; break; }
    }
    if (i < 0) return mabJson_({ok:false, r:'login'});

    const row = i + 2, r = rows[i];
    const status = String(r[3] || '').trim().toLowerCase();
    const approvedStatus = String(
      PropertiesService.getScriptProperties().getProperty('MAB_APPROVED_STATUS') || ''
    ).trim().toLowerCase();
    // Fail closed: only the explicitly configured approved status can log in.
    if (!approvedStatus || status !== approvedStatus) {
      return mabJson_({ok:false, r:'login'});
    }
    const failText = String(r[6] == null ? '' : r[6]).trim();
    const parsedFails = failText === '' ? 0 : Number(failText);
    // Fail closed on corrupted counters; never let negative/fractional values bypass lockout.
    const fails = Number.isInteger(parsedFails) && parsedFails >= 0
      ? Math.min(parsedFails, MAX_FAILS) : MAX_FAILS;
    if (fails >= MAX_FAILS) return mabJson_({ok:false, r:'lock'});

    const stored = String(r[2] || '');
    const parts = stored.split('$');
    if (parts.length !== 3 || parts[0] !== PIN_HASH_VERSION) {
      return mabJson_({ok:false, r:'migration'});
    }
    const expected = mabPinHash_(pin, parts[1], pepper);
    if (!mabConstantTimeEqual_(expected, parts[2])) {
      u.getRange(row, 7).setValue(fails + 1);
      return mabJson_({ok:false, r:'login'});
    }

    const savedDevice = String(r[4] || '').trim();
    if (savedDevice && savedDevice !== device) {
      return mabJson_({ok:false, r:'login'});
    }
    if (!savedDevice) u.getRange(row, 5).setValue(device);
    u.getRange(row, 6).setValue(new Date());
    u.getRange(row, 7).setValue(0);

    const graceValue = Number(S.s.getRange('B1').getValue());
    const grace = isNaN(graceValue) ? DEF_GRACE : graceValue;
    // The legacy encrypted bundle still requires its 32-byte secretbox key.
    // Keep it in Script Properties (never in frontend source) and return it
    // only after successful POST authentication. The browser necessarily
    // receives this key to decrypt the app; this is compatibility, not DRM.
    const appKeyB64 = String(
      PropertiesService.getScriptProperties().getProperty('MAB_APP_DECRYPTION_KEY_B64') || ''
    ).trim();
    let appKeyBytes;
    try {
      if (!/^[A-Za-z0-9+/]{43}=$/.test(appKeyB64)) throw new Error('bad_key');
      appKeyBytes = Utilities.base64Decode(appKeyB64);
      if (!appKeyBytes || appKeyBytes.length !== 32) throw new Error('bad_key');
    } catch (_) {
      return mabJson_({ok:false, r:'server'});
    }
    // Issue a signed offline grant only after successful PIN, approval, and device checks.
    // If the signer is not configured in this isolated test environment, keep online
    // login available but explicitly withhold offline authorization.
    let offlineGrant = null;
    try {
      offlineGrant = mabIssueOfflineGrant_(n, device);
    } catch (_) {
      offlineGrant = null;
    }
    return mabJson_({
      ok:true,
      k:appKeyB64,
      grace:grace,
      offlineGrant:offlineGrant,
      offlineGrantStatus:offlineGrant ? 'issued' : 'unavailable'
    });
  } catch (err) {
    return mabJson_({ok:false, r:'server'});
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

// GET intentionally does not authenticate. Never put PIN/mobile/device in URL.
function doGet() {
  return mabJson_({ok:false, r:'post_required'});
}


/**
 * Manual administrator unlock.
 * Run only from the Apps Script editor by an authorized spreadsheet/script
 * editor after independently verifying the user's identity.
 * Example: adminUnlockUser('3001234567')
 * This function is not exposed through doGet/doPost.
 */
function adminUnlockUser(mobile) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const n = mabNormMobile_(mobile);
    if (n.length !== 10) throw new Error('Enter a valid 10-digit mobile number.');
    const S = mabSheet_(), u = S.u, last = u.getLastRow();
    if (last < 2) throw new Error('No user rows found.');
    const rows = u.getRange(2, 1, last - 1, 7).getDisplayValues();
    let row = -1;
    for (let i = 0; i < rows.length; i++) {
      if (mabNormMobile_(rows[i][0]) === n) { row = i + 2; break; }
    }
    if (row < 0) throw new Error('User not found.');
    // Require an existing audit sheet before changing the lockout counter.
    // This administrative helper must never create or alter workbook structure.
    const audit = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('سیکیورٹی لاگ');
    if (!audit || audit.getLastRow() < 1) {
      throw new Error('Security log sheet is missing or empty; unlock refused without changes.');
    }
    const oldFails = Number(u.getRange(row, 7).getValue()) || 0;
    const actor = Session.getActiveUser().getEmail() || 'editor-identity-unavailable';
    u.getRange(row, 7).setValue(0);
    audit.appendRow([new Date(), 'manual_unlock', '******' + n.slice(-4), oldFails, actor]);
    SpreadsheetApp.flush();
    return 'Unlocked. Previous failed attempts: ' + oldFails +
      '. Actor recorded as: ' + actor;
  } finally {
    lock.releaseLock();
  }
}


/**
 * Manual administrator device reset.
 * Run only from Apps Script editor after independently verifying the user.
 * This is deliberately not exposed through doGet/doPost.
 * Example: adminResetUserDevice('3001234567')
 */
function adminResetUserDevice(mobile) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const n = mabNormMobile_(mobile);
    if (n.length !== 10) throw new Error('Enter a valid 10-digit mobile number.');
    const S = mabSheet_(), u = S.u, last = u.getLastRow();
    if (last < 2) throw new Error('No user rows found.');
    const rows = u.getRange(2, 1, last - 1, 7).getDisplayValues();
    let row = -1;
    for (let i = 0; i < rows.length; i++) {
      if (mabNormMobile_(rows[i][0]) === n) { row = i + 2; break; }
    }
    if (row < 0) throw new Error('User not found.');
    const audit = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('سیکیورٹی لاگ');
    if (!audit || audit.getLastRow() < 1) {
      throw new Error('Security log sheet is missing or empty; device reset refused without changes.');
    }
    const oldDevice = String(u.getRange(row, 5).getValue() || '');
    const actor = Session.getActiveUser().getEmail() || 'editor-identity-unavailable';
    // Log before mutation so a failed audit write cannot leave an unrecorded reset.
    audit.appendRow([new Date(), 'admin_device_reset', '******' + n.slice(-4),
      oldDevice ? 'bound_device_present' : 'no_device_bound', actor]);
    u.getRange(row, 5).clearContent();
    SpreadsheetApp.flush();
    return 'Device binding reset. User must sign in again on the verified device.';
  } finally {
    lock.releaseLock();
  }
}


/**
 * Administrator approval/rejection for an existing user row.
 * Run only in Apps Script editor by an authorized administrator.
 * Configure MAB_APPROVED_STATUS and MAB_REJECTED_STATUS Script Properties first.
 * Example: adminSetUserApproval('3001234567', true)
 *          adminSetUserApproval('3001234567', false)
 * This function is not exposed through doGet/doPost.
 */
function adminSetUserApproval(mobile, approve) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (approve !== true && approve !== false) {
      throw new Error('Approval must be true or false.');
    }
    const props = PropertiesService.getScriptProperties();
    const approved = String(props.getProperty('MAB_APPROVED_STATUS') || '').trim();
    const rejected = String(props.getProperty('MAB_REJECTED_STATUS') || '').trim();
    if (!approved || !rejected || approved.toLowerCase() === rejected.toLowerCase()) {
      throw new Error('Configure distinct MAB_APPROVED_STATUS and MAB_REJECTED_STATUS values first.');
    }
    const nextStatus = approve ? approved : rejected;
    const n = mabNormMobile_(mobile);
    if (n.length !== 10) throw new Error('Enter a valid 10-digit mobile number.');
    const S = mabSheet_(), u = S.u, last = u.getLastRow();
    if (last < 2) throw new Error('No user rows found.');
    const rows = u.getRange(2, 1, last - 1, 7).getDisplayValues();
    let row = -1;
    for (let i = 0; i < rows.length; i++) {
      if (mabNormMobile_(rows[i][0]) === n) { row = i + 2; break; }
    }
    if (row < 0) throw new Error('User not found.');
    const audit = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('سیکیورٹی لاگ');
    if (!audit || audit.getLastRow() < 1) {
      throw new Error('Security log sheet is missing or empty; approval change refused.');
    }
    const oldStatus = String(u.getRange(row, 4).getDisplayValue() || '').trim();
    const actor = Session.getActiveUser().getEmail() || 'editor-identity-unavailable';
    // Audit first: if logging fails, do not change the user's status.
    audit.appendRow([new Date(), approve ? 'admin_approve' : 'admin_reject',
      '******' + n.slice(-4), oldStatus, nextStatus, actor]);
    u.getRange(row, 4).setValue(nextStatus);
    SpreadsheetApp.flush();
    return approve ? 'User approved. Login is now permitted.' : 'User rejected. Login remains blocked.';
  } finally {
    lock.releaseLock();
  }
}

/**
 * Read-only preflight for PIN migration. Returns row numbers and counts only.
 * Does not modify the spreadsheet or expose PIN/mobile values.
 */
function auditUsersBeforePinMigration() {
  // Strictly read-only: never call mabSheet_(), which can rename/clear/create sheets.
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const u = ss.getSheetByName('صارفین');
  if (!u) throw new Error('User sheet "صارفین" not found; audit stopped without changing the spreadsheet.');
  const last = u.getLastRow();
  if (last < 2) return {ok:true, rows:0, duplicateMobileGroups:[], invalidMobileRows:[], invalidPinRows:[], invalidHashRows:[], blankPinRows:[]};
  const rows = u.getRange(2, 1, last - 1, 3).getDisplayValues();
  const seen = {}, duplicates = [], invalidMobileRows = [], invalidPinRows = [], invalidHashRows = [], blankPinRows = [];
  rows.forEach((r, i) => {
    const rowNo = i + 2, raw = String(r[0] || '').trim(), digits = raw.replace(/\D/g, '');
    const normalized = mabNormMobile_(raw);
    if (!/^(03\d{9}|3\d{9}|923\d{9})$/.test(digits) || normalized.length !== 10) invalidMobileRows.push(rowNo);
    else { if (!seen[normalized]) seen[normalized] = []; seen[normalized].push(rowNo); }
    const pin = String(r[2] || '').trim();
    if (!pin) blankPinRows.push(rowNo);
    else if (pin.indexOf(PIN_HASH_VERSION + '$') === 0) {
      const hashParts = pin.split('$');
      if (hashParts.length !== 3 || !/^(?:[a-f0-9]{32}|[a-f0-9]{64})$/.test(hashParts[1]) ||
          !/^[A-Za-z0-9+/]{43}=$/.test(hashParts[2])) invalidHashRows.push(rowNo);
    } else if (!/^\d{4,8}$/.test(pin)) invalidPinRows.push(rowNo);
  });
  Object.keys(seen).forEach(k => { if (seen[k].length > 1) duplicates.push(seen[k]); });
  return {
    ok: !duplicates.length && !invalidMobileRows.length && !invalidPinRows.length && !invalidHashRows.length,
    rows: rows.length,
    duplicateMobileGroups: duplicates,
    invalidMobileRows: invalidMobileRows,
    invalidPinRows: invalidPinRows,
    invalidHashRows: invalidHashRows,
    blankPinRows: blankPinRows,
    note:'Read-only; migration is blocked until all blocking findings are resolved. Blank PIN rows are skipped.'
  };
}


/**
 * Offline Grant v1 — signing helper called by doPost/login after successful authentication.
 *
 * Required Script Properties (never commit these values):
 *   MAB_OFFLINE_PRIVATE_KEY_PEM       PKCS#8 RSA private key, PEM format
 *   MAB_OFFLINE_KEY_VERSION           e.g. "test-1"
 *   MAB_OFFLINE_SUBJECT_PEPPER        independent random secret, 32+ chars
 *
 * The matching public key must be exported as SPKI DER and configured only
 * in the browser verifier. Never store or return the private key in HTML.
 *
 * This function deliberately issues a maximum 72-hour grant. It is not wired
 * into login until the frontend verifier and app-decryption-key flow are
 * integrated and tested together.
 */
function mabIssueOfflineGrant_(mobile, device) {
  const props = PropertiesService.getScriptProperties();
  const privatePem = String(props.getProperty('MAB_OFFLINE_PRIVATE_KEY_PEM') || '');
  const keyVersion = String(props.getProperty('MAB_OFFLINE_KEY_VERSION') || '').trim();
  const subjectPepper = String(props.getProperty('MAB_OFFLINE_SUBJECT_PEPPER') || '');
  const n = mabNormMobile_(mobile);
  const d = String(device || '').trim();

  if (!/^3\d{9}$/.test(n) || !d || d.length > 160 ||
      subjectPepper.length < 32 ||
      !/^-----BEGIN PRIVATE KEY-----[\s\S]+-----END PRIVATE KEY-----$/.test(privatePem) ||
      !/^[A-Za-z0-9._-]{1,32}$/.test(keyVersion)) {
    throw new Error('Offline grant signer is not configured correctly.');
  }

  const issuedAt = Math.floor(Date.now() / 1000);
  const claims = {
    v: 1,
    sub: Utilities.base64EncodeWebSafe(
      Utilities.computeHmacSha256Signature('MAB-OFFLINE-SUBJECT-V1:' + n, subjectPepper)
    ).replace(/=+$/g, ''),
    device: d,
    iat: issuedAt,
    exp: issuedAt + (72 * 60 * 60),
    keyVersion: keyVersion,
    jti: Utilities.getUuid().replace(/-/g, '')
  };
  // Sign the exact UTF-8 JSON bytes. Client must verify this string before parsing.
  const payload = JSON.stringify(claims);
  const signature = Utilities.computeRsaSha256Signature(
    payload, privatePem, Utilities.Charset.UTF_8
  );
  return {
    payload: payload,
    signature: Utilities.base64Encode(signature),
    keyVersion: keyVersion,
    alg: 'RS256'
  };
}
