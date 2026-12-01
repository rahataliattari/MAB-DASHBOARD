/* MAB POST login client — isolated integration candidate.
 * Never falls back to GET and never reads the legacy config.server property.
 * Load offline-grant-client.js and offline-grant-runtime.js before this file.
 */
(function (root) {
  'use strict';

  async function login(options) {
    options = options || {};
    var endpoint = String(options.endpoint || '').trim();
    var mobile = String(options.mobile || '').trim();
    var pin = String(options.pin || '').trim();
    var device = String(options.device || '').trim();

    if (!endpoint || !/^https:\/\//i.test(endpoint) ||
        !/^03\d{9}$/.test(mobile) || !/^\d{4,8}$/.test(pin) ||
        !device || device.length > 160) {
      return {ok:false, reason:'invalid_request'};
    }

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timeout = controller ? setTimeout(function () { controller.abort(); }, 15000) : null;
    var response;
    try {
      response = await fetch(endpoint, {
        method:'POST',
        headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},
        body:new URLSearchParams({action:'login', n:mobile, p:pin, d:device}).toString(),
        redirect:'follow',
        cache:'no-store',
        signal:controller ? controller.signal : undefined
      });
      if (!response.ok) return {ok:false, reason:'http_error'};
      var result = await response.json();
      if (!result || result.ok !== true) return {ok:false, reason:String(result && result.r || 'login_denied')};
      if (typeof result.k !== 'string' || !result.k) return {ok:false, reason:'missing_app_key'};

      var grantStored = false;
      if (result.offlineGrant && result.offlineGrantStatus === 'issued' &&
          root.MABOfflineSession && typeof root.MABOfflineSession.accept === 'function') {
        var accepted = await root.MABOfflineSession.accept(result.offlineGrant, {
          publicKeys:options.publicKeys || {},
          expectedDevice:device
        });
        grantStored = accepted.ok === true;
      }
      // A valid online login remains usable when offline signing is not configured.
      // It must not be represented as offline-authorized unless grantStored is true.
      return {
        ok:true,
        appKeyB64:result.k,
        grace:result.grace,
        offlineGrantStored:grantStored
      };
    } catch (_) {
      return {ok:false, reason:'network_or_response_error'};
    } finally {
      if (timeout !== null) clearTimeout(timeout);
    }
  }

  root.MABSecureLogin = Object.freeze({login:login});
})(globalThis);
