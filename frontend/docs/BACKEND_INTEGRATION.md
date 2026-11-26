# Connect KRONOS to FastAPI

The source brief describes services and features. It supplies no OpenAPI file, backend checkout, credentials or running service. The connected frontend implements transport, schema validation and screen-level workflows. All HTTP and stream bindings start empty. A connected request without a binding fails visibly.

## 1. Collect the backend contract

Open the existing `security/` root and inspect `backend/` for router prefixes, authentication dependencies, response models, authorization checks, stream handshakes and CORS configuration. If FastAPI exposes its schema, export it from the configured OpenAPI URL. Compare the running version with the checkout used for deployment.

Confirm the session mechanism first. This delivery uses a server-managed cookie session, credentialed fetch, and cookie-authenticated EventSource/WebSocket. If the backend uses another scheme, adapt the transport and session refresh before enabling connected sign-in. A frontend role only controls presentation. The backend must authorize reading private data, downloads, pairing, laboratory access and every mutation.

## 2. Configure the separate frontend

Copy `.env.example` to `.env.local` in the extracted folder or your chosen `security/frontend/`. Set the actual address and restart the Vite process.

```dotenv
VITE_WORKSPACE_MODE=connected
VITE_API_BASE_URL=http://127.0.0.1:8000
VITE_AUTH_REMEMBER_SESSION=false
```

The address can include a deployment prefix. Vite embeds these public values at build time. Use the same connected settings for the production build. Keep Gemini keys, SMTP passwords, session signing keys and all backend credentials on the server. Enable the remember-session control only after implementing the backend's supported option.

## 3. Map verified operations

In `src/api/mappings.ts`, register each verified method and path, with optional `encode` and `decode` functions for body and result conversion. A path may be a function for ID-based routes. Encode any path parameter. The example below describes a mapping factory, so no unverified route is implied.

```ts
import { sessionSchema } from './schema'
import type { Endpoint } from './mappings'

function sessionBinding(verifiedPath: string): Endpoint {
  return {
    method: 'GET',
    path: verifiedPath,
    decode: raw => raw === null ? null : sessionSchema.parse(raw)
  }
}
```

If a verified session response wraps a user object or uses different field names, translate it before parsing. `encode` can remove an ID that is already part of a URL or map the expected query/body shape. GET mappings use the encoded object's properties as query parameters. Authentication and any body carrying a secret must use the backend's approved body-bearing method. PDF responses use `format: 'pdf'`.

The workspace loader reads the 16 normalized keys in `workspaceSchema.shape`. Some backends expose a composite dashboard snapshot. In that case, adapt the connected branch of `WorkspaceProvider` to fetch the snapshot once and parse the same schema. Preserve missing metrics as null and source empty collections from verified API responses. A missing mapping or malformed record surfaces an error with a retry control.

## 4. Wire authorization and streaming

For cookie sessions across origins, enable credentialed CORS for the frontend's exact origin and use compatible cookie attributes. Configure the server's origin and anti-CSRF checks. Implement the verified anti-CSRF handshake in `mutationHeaders()` when required. Keep access tokens out of URL query strings and logs.

Register the two eligible stream entries with their verified path, protocol and optional SSE event name. The client reconnects with a bounded backoff, closes on unmount and validates feature messages. Adapters for different event envelopes or WebSocket subprotocols belong at this boundary. Use HTTPS/WSS in deployment.

Remote pairing begins with a server challenge and finishes after the backend verifies agent possession. Verify expiry and identity on the server, then refresh inventory. For separate-laptop use, configure reachable addresses in the backend/agent and matching TLS and origin settings. An entered name or IP address alone cannot authenticate a device.

## 5. Verify with the development backend

Test registration, OTP failure and expiry, login, refresh, logout, recovery and unauthorized deep links. Then exercise a read-only investigation before enabling state changes. Compare SHAP units, nullability, timestamps, confidence scale and agent names with the backend. Confirm the result of each approved action and the incident PDF bytes. Validate SSE/WS disconnect and resume behavior. Add integration tests against your verified responses before deploying the connected build. The standalone results are recorded in `TEST_RESULTS.md`.
