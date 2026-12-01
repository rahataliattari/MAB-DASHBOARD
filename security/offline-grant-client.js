/* MAB Offline Grant v1 browser verifier.
 * Public-key verification only. Never put a private key or pepper in this file.
 * This verifier does not itself decrypt/open the application bundle.
 */
(function (root) {
  'use strict';

  function decodeBase64(value) {
    if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length > 8192) {
      throw new Error('bad_base64');
    }
    var raw = atob(value);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  async function verify(grant, options) {
    try {
      options = options || {};
      if (!root.crypto || !root.crypto.subtle || typeof TextEncoder === 'undefined') return {ok:false, reason:'crypto_unavailable'};
      if (!grant || typeof grant !== 'object' ||
          typeof grant.payload !== 'string' || grant.payload.length < 2 ||
          grant.payload.length > 4096 ||
          typeof grant.signature !== 'string' ||
          typeof grant.keyVersion !== 'string' ||
          grant.alg !== 'RS256') return {ok:false, reason:'malformed_grant'};

      if (typeof options.expectedDevice !== 'string' || !options.expectedDevice || options.expectedDevice.length > 160) return {ok:false, reason:'missing_device_context'};
      var publicKeys = options.publicKeys || {};
      var spki = publicKeys[grant.keyVersion];
      if (typeof spki !== 'string' || !spki) return {ok:false, reason:'unknown_key_version'};

      var key = await root.crypto.subtle.importKey(
        'spki', decodeBase64(spki),
        {name:'RSASSA-PKCS1-v1_5', hash:'SHA-256'},
        false, ['verify']
      );
      var valid = await root.crypto.subtle.verify(
        {name:'RSASSA-PKCS1-v1_5'}, key,
        decodeBase64(grant.signature),
        new TextEncoder().encode(grant.payload)
      );
      if (!valid) return {ok:false, reason:'signature_invalid'};

      // Parse only after signature verification; do not re-serialize before verify.
      var c = JSON.parse(grant.payload);
      var required = ['v','sub','device','iat','exp','keyVersion','jti'];
      if (!c || typeof c !== 'object' || Array.isArray(c) ||
          Object.keys(c).length !== required.length ||
          required.some(function (k) { return !Object.prototype.hasOwnProperty.call(c,k); }) ||
          c.v !== 1 || typeof c.sub !== 'string' || !/^[A-Za-z0-9_-]{20,100}$/.test(c.sub) ||
          typeof c.device !== 'string' || !c.device || c.device.length > 160 ||
          !Number.isSafeInteger(c.iat) || !Number.isSafeInteger(c.exp) ||
          c.exp <= c.iat || c.exp - c.iat > 72 * 60 * 60 ||
          c.keyVersion !== grant.keyVersion ||
          typeof c.jti !== 'string' || !/^[A-Za-z0-9]{16,64}$/.test(c.jti)) {
        return {ok:false, reason:'invalid_claims'};
      }

      var now = Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
      var nowSec = Math.floor(now / 1000);
      var skew = 5 * 60;
      if (c.iat > nowSec + skew || nowSec >= c.exp) return {ok:false, reason:'expired_or_future'};
      if (options.expectedDevice && c.device !== options.expectedDevice) return {ok:false, reason:'device_mismatch'};
      if (options.expectedSubject && c.sub !== options.expectedSubject) return {ok:false, reason:'subject_mismatch'};

      // Local clock rollback detection is a warning gate only; browser storage/time
      // are user-controlled and cannot provide a hardware-backed guarantee.
      if (Number.isFinite(options.lastSeenMs) && now < options.lastSeenMs - skew * 1000) {
        return {ok:false, reason:'clock_rollback'};
      }
      return {ok:true, claims:c, lastSeenMs:now};
    } catch (_) {
      return {ok:false, reason:'verification_error'};
    }
  }

  root.MABOfflineGrant = Object.freeze({verify:verify});
})(globalThis);
