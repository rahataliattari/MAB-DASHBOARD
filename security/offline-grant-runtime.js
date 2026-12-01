/* MAB Offline Grant runtime adapter — candidate only.
 * Depends on offline-grant-client.js (MABOfflineGrant.verify).
 * Stores only a signed grant and last-seen timestamp. This is NOT secure storage:
 * browser storage can be copied or edited; signature verification is mandatory
 * every time an offline session is considered.
 */
(function (root) {
  'use strict';

  var GRANT_KEY = 'mab_offline_grant_v1';
  var SEEN_KEY = 'mab_offline_seen_v1';

  function read(key) {
    try { return root.localStorage.getItem(key); } catch (_) { return null; }
  }
  function write(key, value) {
    try { root.localStorage.setItem(key, value); return true; } catch (_) { return false; }
  }
  function clear() {
    try {
      root.localStorage.removeItem(GRANT_KEY);
      root.localStorage.removeItem(SEEN_KEY);
    } catch (_) {}
  }

  async function accept(grant, options) {
    options = options || {};
    if (!root.MABOfflineGrant || typeof root.MABOfflineGrant.verify !== 'function') {
      return {ok:false, reason:'verifier_unavailable'};
    }
    var result = await root.MABOfflineGrant.verify(grant, {
      publicKeys: options.publicKeys || {},
      expectedDevice: options.expectedDevice,
      expectedSubject: options.expectedSubject,
      nowMs: options.nowMs
    });
    if (!result.ok) return result;
    var saved = write(GRANT_KEY, JSON.stringify(grant));
    var seen = write(SEEN_KEY, String(result.lastSeenMs));
    if (!saved || !seen) { clear(); return {ok:false, reason:'storage_unavailable'}; }
    return {ok:true, claims:result.claims};
  }

  async function check(options) {
    options = options || {};
    if (!root.MABOfflineGrant || typeof root.MABOfflineGrant.verify !== 'function') {
      return {ok:false, reason:'verifier_unavailable'};
    }
    var raw = read(GRANT_KEY);
    if (!raw) return {ok:false, reason:'grant_missing'};
    var grant;
    try { grant = JSON.parse(raw); } catch (_) {
      clear();
      return {ok:false, reason:'grant_corrupt'};
    }
    var previous = Number(read(SEEN_KEY));
    var result = await root.MABOfflineGrant.verify(grant, {
      publicKeys: options.publicKeys || {},
      expectedDevice: options.expectedDevice,
      expectedSubject: options.expectedSubject,
      lastSeenMs: Number.isFinite(previous) && previous > 0 ? previous : undefined,
      nowMs: options.nowMs
    });
    if (!result.ok) {
      if (['expired_or_future','signature_invalid','invalid_claims','device_mismatch',
           'unknown_key_version','malformed_grant','grant_corrupt'].indexOf(result.reason) >= 0) clear();
      return result;
    }
    if (!write(SEEN_KEY, String(result.lastSeenMs))) {
      return {ok:false, reason:'storage_unavailable'};
    }
    return {ok:true, claims:result.claims};
  }

  root.MABOfflineSession = Object.freeze({accept:accept, check:check, clear:clear});
})(globalThis);
