# Loka matching alerts

This is a private Cloudflare Worker. Only the exchange Pages service may call it via the `ALERTS` service binding. Keep both public URL options disabled. The SQLite Durable Object persists one VAPID keypair and handles subscriptions. Only the public key is returned. No additional secret file is needed.

Run `npm ci --ignore-scripts` and `npm test` in this directory. The build uses the workspace esbuild binary. The integration test uses the workspace Wrangler installation’s Miniflare runtime with a local EXCHANGE binding and outgoing push requests intercepted. The replay removes Numerion Labs from a snapshot of the real exchange directory, then restores the same record. No message is sent to a person.

Run `node build.mjs` to write a self-contained deployment directory. Only `dist/worker.js` and `dist/wrangler.jsonc` belong in the private Worker release. The configuration in the source tree is a template for that directory. Do not upload this bundle to a public static asset path. If a parent project redirects Wrangler deployments, stage the two files in an isolated directory. Release the private Worker before binding the Pages project to it.

## Data lifecycle

- GET returns a VAPID public key. Reading the key does not enroll a device.
- POST begins only after browser permission and push subscription. The opaque device token is digested before storage. Only browser delivery credentials, directory filters, locale, expiry, and a cursor are retained for the device. A new filter begins at the current directory. An unchanged posting renews the watch without losing arrivals since its last check.
- The initial baseline is silent. An hourly alarm checks the public directory, matching only newly observed domains with the same matching function used on the exchange. Delivery requires a new related project. Alerts explicitly leave pricing, cash flows, and availability unverified. Directory failures do not clear the prior baseline. Unsuccessful provider responses are retried on the next hourly check, except 404 and 410 which retire an endpoint.
- DELETE is idempotent. It removes the specified watch and cancels the alarm if no watches remain. Watches expire after 90 days without renewal, or sooner if the browser subscription expires. Public domain identifiers remain in the shared index for deduplication.

The Pages route should enforce same-origin writes and a small JSON body limit. The endpoint must never accept an untrusted provider URL or follow redirects. The Worker permits dedicated browser push services only, using manual redirects because the Workers runtime does not support redirect mode "error".
