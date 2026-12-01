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
 *
 * This candidate implements LOGIN only. It intentionally does not implement
 * signup or activity logging because those handlers were not present in the
 * complete Code.gs supplied for the audit.
 */
const DEF_GRACE = 3;
const MAX_FAILS = 5;
const PIN_HASH_VERSION = 'v2';

function mabSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let u = ss.getSheetByName('صارفین');
  if (!u) {
    u = ss.getSheets()[0];
    u.setName('صارفین');
    u.clear();
    u.appendRow(['موبائل نمبر','نام','پن','حالت (خالی=اجازت، بند لکھیں=بند)','ڈیوائس (خود بھرتا ہے)','آخری بار','غلط کوششیں']);
    u.getRange('A:A').setNumberFormat('@');
    u.getRange('C:C').setNumberFormat('@');
    u.setFrozenRows(1);
  }
  let s = ss.getSheetByName('ترتیبات');
  if (!s) {
    s = ss.insertSheet('ترتیبات');
    s.getRange('A1:B1').setValues([['آف لائن دن', DEF_GRACE]]);
    s.getRange('A2').setValue('اوپر والا عدد بدلیں تو سب پر لاگو ہو گا۔');
  }
  return {u:u, s:s};
}

function mabNormMobile_(v) {
  return String(v == null ? '' : v).replace(/\D/g, '').slice(-10);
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
    if (['action', 'n', 'p', 'd'].indexOf(key) < 0) {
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
function auditUsersBeforePinMigration() {
  const S = mabSheet_(), u = S.u, last = u.getLastRow();
  if (last < 2) return {ok:true, rows:0, duplicates:[], invalidMobileRows:[],
    invalidPinRows:[], blankPinRows:[], note:'No user rows found.'};

  const rows = u.getRange(2, 1, last - 1, 3).getDisplayValues();
  const seen = {}, duplicates = [], invalidMobileRows = [];
  const invalidPinRows = [], blankPinRows = [];

  rows.forEach((r, i) => {
    const sheetRow = i + 2;
    const rawMobile = String(r[0] || '').trim();
    const digits = rawMobile.replace(/\\D/g, '');
    const normalized = mabNormMobile_(rawMobile);
    const validMobile = /^(03\\d{9}|3\\d{9}|923\\d{9})$/.test(digits);
    if (!rawMobile || !validMobile || normalized.length !== 10) {
      invalidMobileRows.push(sheetRow);
    } else {
      if (!seen[normalized]) seen[normalized] = [];
      seen[normalized].push(sheetRow);
    }

    const pin = String(r[2] || '').trim();
    if (!pin) blankPinRows.push(sheetRow);
    else if (pin.indexOf(PIN_HASH_VERSION + '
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
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const p = mabParsePost_(e);
    if (!p || !Object.keys(p).length) return mabJson_({ok:false, r:'request'});
    const action = String(p.action || '');
    if (action !== 'login') return mabJson_({ok:false, r:'request'});
    const n = mabNormMobile_(p.n);
    const pin = String(p.p || '').trim();
    const device = String(p.d || '').trim();
    if (n.length !== 10 || !/^\d{4,12}$/.test(pin) ||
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
    if (status === 'بند' || status === 'block' || status === 'blocked') {
      return mabJson_({ok:false, r:'login'});
    }
    const fails = Number(r[6]) || 0;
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
    // K_B64 is intentionally not returned here: it is a client-side key in
    // the legacy design and must be handled in a separate offline-key redesign.
    return mabJson_({ok:true, grace:grace});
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
    const oldFails = Number(u.getRange(row, 7).getValue()) || 0;
    u.getRange(row, 7).setValue(0);

    let audit = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('سیکیورٹی لاگ');
    if (!audit) {
      audit = SpreadsheetApp.getActiveSpreadsheet().insertSheet('سیکیورٹی لاگ');
      audit.appendRow(['وقت','کارروائی','موبائل (آخری 4)','پہلی کوششوں کی تعداد','ایڈمن اکاؤنٹ']);
      audit.setFrozenRows(1);
    }
    const actor = Session.getActiveUser().getEmail() || 'editor-identity-unavailable';
    audit.appendRow([new Date(), 'manual_unlock', '******' + n.slice(-4), oldFails, actor]);
    SpreadsheetApp.flush();
    return 'Unlocked. Previous failed attempts: ' + oldFails +
      '. Actor recorded as: ' + actor;
  } finally {
    lock.releaseLock();
  }
}
) === 0) {
      // Already migrated; no raw secret is included in the report.
    } else if (!/^\\d{4,8}$/.test(pin)) {
      invalidPinRows.push(sheetRow);
    }
  });

  Object.keys(seen).forEach(key => {
    if (seen[key].length > 1) duplicates.push(seen[key]);
  });
  return {
    ok: duplicates.length === 0 && invalidMobileRows.length === 0 &&
      invalidPinRows.length === 0,
    rows: rows.length,
    duplicateMobileGroups: duplicates,
    invalidMobileRows: invalidMobileRows,
    invalidPinRows: invalidPinRows,
    blankPinRows: blankPinRows,
    note:'Read-only report. Resolve every flagged row before PIN migration.'
  };
}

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
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const p = mabParsePost_(e);
    if (!p || !Object.keys(p).length) return mabJson_({ok:false, r:'request'});
    const action = String(p.action || '');
    if (action !== 'login') return mabJson_({ok:false, r:'request'});
    const n = mabNormMobile_(p.n);
    const pin = String(p.p || '').trim();
    const device = String(p.d || '').trim();
    if (n.length !== 10 || !/^\d{4,12}$/.test(pin) ||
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
    if (status === 'بند' || status === 'block' || status === 'blocked') {
      return mabJson_({ok:false, r:'login'});
    }
    const fails = Number(r[6]) || 0;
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
    // K_B64 is intentionally not returned here: it is a client-side key in
    // the legacy design and must be handled in a separate offline-key redesign.
    return mabJson_({ok:true, grace:grace});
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
    const oldFails = Number(u.getRange(row, 7).getValue()) || 0;
    u.getRange(row, 7).setValue(0);

    let audit = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('سیکیورٹی لاگ');
    if (!audit) {
      audit = SpreadsheetApp.getActiveSpreadsheet().insertSheet('سیکیورٹی لاگ');
      audit.appendRow(['وقت','کارروائی','موبائل (آخری 4)','پہلی کوششوں کی تعداد','ایڈمن اکاؤنٹ']);
      audit.setFrozenRows(1);
    }
    const actor = Session.getActiveUser().getEmail() || 'editor-identity-unavailable';
    audit.appendRow([new Date(), 'manual_unlock', '******' + n.slice(-4), oldFails, actor]);
    SpreadsheetApp.flush();
    return 'Unlocked. Previous failed attempts: ' + oldFails +
      '. Actor recorded as: ' + actor;
  } finally {
    lock.releaseLock();
  }
}
