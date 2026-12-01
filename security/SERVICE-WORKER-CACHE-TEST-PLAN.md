# Service Worker Cache & Offline Test Cases

## Status
Test specification only. These cases have not yet been executed on the live site or a test deployment. This document does not authorize deployment or merging.

## Test environment
- Use a separate test branch or local static copy where possible.
- Use Android Chrome and Edge, with DevTools/remote inspection if available.
- Do not use real PINs, real user data, or production credentials.
- Record browser version, test date, request URL category (redacted), expected result, actual result, and pass/fail.
- Verify the exact Service Worker script currently served by the test origin before running cases.

## Expected cache policy
- Only same-origin GET requests with no query string may enter Cache Storage.
- Cross-origin requests must bypass Cache Storage.
- All GET requests with any query string must bypass Cache Storage.
- Non-GET requests are not intercepted by this handler.
- Same-origin query-free successful basic responses may be cached and used as offline fallback.
- Network errors for uncached resources should fail normally; the worker must not fabricate a successful response.

## Test cases

### A. Cache eligibility
1. Load a same-origin GET asset without a query string. Confirm a successful basic response is stored in cache analytics-v4.
2. Request a same-origin GET URL with a harmless query string such as ?v=1. Confirm the response is not added to Cache Storage.
3. Request a same-origin URL with authentication-like query keys (n, p, a, d, t). Confirm it is not cached.
4. Request a cross-origin GET resource with no query string. Confirm it is not cached by this worker.
5. Request a cross-origin GET resource with a query string. Confirm it is not cached.
6. Send a POST request. Confirm this fetch handler does not add it to Cache Storage.

### B. Offline behavior
7. First load and cache a same-origin query-free static asset while online. Switch to airplane mode and request it again. Confirm the cached response is returned.
8. Request a same-origin query-bearing resource while offline. Confirm it fails rather than being served from Cache Storage.
9. Request a cross-origin API resource while offline. Confirm it fails rather than being served from Cache Storage.
10. Request a same-origin query-free resource that was never cached. Confirm it fails normally.
11. Return online and retry uncached/API requests. Confirm fresh network responses are returned.

### C. Cache version lifecycle
12. Seed an older cache name in the test origin, then install/activate the worker. Confirm old cache names are deleted and analytics-v4 remains.
13. Confirm the new worker activates and claims controlled clients after activation.
14. Confirm an already open tab transitions to the new worker as expected; reload once if required by browser lifecycle.

### D. HTTP cache and request behavior
15. Inspect the network request for a query-bearing/cross-origin request and confirm the worker creates a request with cache mode no-store.
16. Confirm the browser can read the API response where the application requires JSON; do not use no-cors for readable authentication responses.
17. Confirm redirects, opaque responses, and network failures do not cause cross-origin content to be inserted into Cache Storage.
18. Confirm same-origin non-GET requests are not accidentally handled as cacheable GETs.

## Important implementation caveats to verify
- cache: no-store on the constructed Request should be supported by the target browsers and accepted for the request mode/credentials used by the app.
- This Service Worker cannot erase copies retained by browser diagnostics, server logs, proxies, or a prior browser HTTP cache.
- Existing caches are deleted on activation, but browser HTTP cache and other storage mechanisms are separate.
- Service Worker behavior can be affected by an older worker controlling an already open page. Test install, activation, and reload lifecycle.
- Cache policy does not fix GET credential exposure by itself; the frontend/backend POST cutover remains required.

## Acceptance criteria
- No cross-origin or query-bearing request appears in Cache Storage.
- No API/authentication response is available offline from Cache Storage.
- Previously cached same-origin query-free static assets can load offline.
- Uncached resources fail safely offline.
- Old Cache Storage versions are removed after activation.
- Android Chrome and Edge both pass the applicable cases.
- Any failure blocks production release until investigated.

## Evidence
Attach redacted screenshots or a short test log. Never include full URLs containing credentials, request bodies, PINs, cookies, tokens, or personal user data.

## Result
Not run. This file is a test plan, not evidence that the Service Worker has passed runtime testing.
