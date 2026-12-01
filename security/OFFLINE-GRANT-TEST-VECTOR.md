# Offline Grant v1 — disposable RSA test vector

This vector is for interoperability testing only. It is not a production key,
does not authorize any real account, and must never be used to configure a
deployed service.

## Fixed signed message

```json
{"v":1,"sub":"dGVzdC1zdWJqZWN0LTAwMQ","device":"install-test-001","iat":1796155200,"exp":1796414400,"keyVersion":"test-vector-1","jti":"grantvector00000001"}
```

- UTF-8 payload bytes: 153
- Algorithm: RSASSA-PKCS1-v1_5 with SHA-256
- Signature encoding: standard Base64
- Test clock for positive verification: `1796155200000` milliseconds
- Expiry: exactly 72 hours after issue time

## Public key (SPKI DER, Base64)

```
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAxhjZH1BmcEd19i9JbzwautJydHm+xRrdBDjJ/cW5geiw1ivDolTPLtEWyxi3HQaU8MOpbrb0gzTwxDM/ESSt7A6Dsnb6tVsolyHmJKYZb786Uy66VzgCemv2lOVKdReu92yRcUF3DohS3eekW5YHcop8nsoWynkq2H6yNA4hz62Ou3m76zFzT3qpZ4OtBp1luBuZZxFXDGZpbhkwPwh7ItxYSsOkjksZOaCmnl9nCBFhUF2XefwO4heF2oA9VworDzljsESK7Fe0006Ndcggq5c9w38ako8l0bMzBAkyZNczBpbugaYaCNet+dT75m8tzAvturtsUloFCV4UwPhwHQIDAQAB
```

## Signature (Base64)

```
lMrReAFBBcU3JH2kYS546/56KCKLDJyfNO2Ucmu5BEVGMzph42908Aji+SzT4LRzLKZ6jbOdXZ5BMhoWEtvyWzVXcoi62MzDOU2ERGc7I25OTCzOuxR+hCOv2Ssy4/zPcAKvrl8SP3kTUytQLUUEUydhRxFYqFG5bZfD6uVHiy8LNt3s/l5xPjnpcKmfrB6u9d/xujeBLgXH8mlrIhOXjKp7mrkWXMTZ45RB2bmuWqUE8jEuJSaKf+IiD77zqOTdk88rBRwd2ou5xAINE1jv3viZko0Lki3ZlhStDKrkMODnjNhf9lEWRFwd9adcih1oWKMv8PSFhcjDaeONDi7CHw==
```

## Expected browser checks

Load `offline-grant-client.js`, then run:

```js
const vector = {
  payload: 'PASTE THE EXACT JSON STRING ABOVE',
  signature: 'PASTE THE SIGNATURE ABOVE',
  keyVersion: 'test-vector-1',
  alg: 'RS256'
};
const options = {
  publicKeys: { 'test-vector-1': 'PASTE THE PUBLIC KEY ABOVE' },
  expectedDevice: 'install-test-001',
  nowMs: 1796155200000
};
await MABOfflineGrant.verify(vector, options); // expected: { ok: true, ... }

const altered = { ...vector, payload: vector.payload.replace('install-test-001', 'install-test-002') };
await MABOfflineGrant.verify(altered, options); // expected: signature_invalid
```

Also verify rejection at `nowMs: 1796414400000` (exact expiry), with a wrong
expected device, and with an unknown key version.

The corresponding private key was generated only to create this public test
vector and is intentionally not retained or committed. Never use this vector
as a live signing key.
