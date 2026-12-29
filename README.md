# LendLoop

**Borrow what you need. Lend what you don't.**

LendLoop is a neighborhood tool-lending board. Neighbors list tools, request a date range, approve or decline incoming requests, and mark loans returned. A public page shows only available tool names and categories. Signed n8n workflows send request notifications and daily overdue reminders.

This is a fictional product built as a take-home assignment. It is not affiliated with any real lender.

## Stack

| Layer | Choice |
| --- | --- |
| UI | Next.js App Router, TypeScript, Tailwind CSS |
| Auth | Clerk |
| Data and backend | Convex (schema, queries, mutations, actions, HTTP actions) |
| Automation | n8n, self-hosted with Docker Compose |
| Tests | Vitest |

## Architecture

```mermaid
flowchart LR
  Browser -->|Clerk session| Next[Next.js App Router]
  Next -->|Convex React client| Convex[Convex functions]
  Convex --> DB[(Convex data)]
  Convex -->|HMAC POST| N8NReq[n8n request-notification]
  N8NCron[n8n overdue-reminders] -->|HMAC GET| ConvexHTTP[Convex HTTP actions]
  N8NReq -->|HMAC write-back| ConvexHTTP
  N8NCron -->|HMAC write-back| ConvexHTTP
  N8NReq --> Notify[Mock log or Slack webhook]
  N8NCron --> Notify
  N8NErr[n8n error workflow] -->|sanitized failure| ConvexHTTP
```

Convex owns authorization, date rules, and persistence. n8n owns delivery. n8n never reads the database directly and never decides whether a request is allowed.

## Local setup

Keys can be added after the code is in place. Until Clerk and Convex values are real, the public page renders sample tools and sign-in stays disabled. `npm run build` succeeds with placeholder or unset public env vars. `NEXT_PUBLIC_*` values are compiled into the client, so set them and run `npm run dev` or `npm run build` again after you add real keys.

### 1. Install

```bash
npm install
cp .env.example .env.local
```

### 2. Clerk

1. Create a Clerk application.
2. Copy the publishable key and secret key into `.env.local`.
3. In the Clerk dashboard, activate the Convex integration and copy the Frontend API URL.
4. Set sign-in and sign-up URLs to `/sign-in` and `/sign-up`.

### 3. Convex

```bash
npx convex dev
```

This creates a deployment, writes `NEXT_PUBLIC_CONVEX_URL` / `CONVEX_DEPLOYMENT`, and regenerates `convex/_generated`.

Then set Convex environment variables (these live on the Convex deployment, not only in `.env.local`):

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-app.clerk.accounts.dev
npx convex env set LENDLOOP_HMAC_SECRET "$(openssl rand -hex 32)"
npx convex env set N8N_REQUEST_WEBHOOK_URL http://host.docker.internal:5678/webhook/lendloop-request
npx convex env set ADMIN_CLERK_USER_IDS user_xxx
```

Use the same `LENDLOOP_HMAC_SECRET` in Convex and n8n. If Convex Cloud cannot reach localhost, expose n8n with a tunnel and put that public webhook URL in `N8N_REQUEST_WEBHOOK_URL`.

Keep `npx convex dev` running while you use the app so functions stay in sync.

### 4. Next.js

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Sign in, list a tool, and use the dashboard views.

The first admin is whoever matches `ADMIN_CLERK_USER_IDS` or `ADMIN_EMAILS` when their Convex profile is synced. Roles are stored in Convex and checked on the server.

### 5. n8n

Set the n8n values in `.env.local` (Compose reads that file if you export it, or pass `--env-file .env.local`):

```bash
docker compose --env-file .env.local up -d
```

Open [http://localhost:5678](http://localhost:5678) and create the owner account.

Import workflows:

1. **Workflows → Import from file**
2. Import `n8n/workflows/error-workflow.json`
3. Import `n8n/workflows/request-notification.json`
4. Import `n8n/workflows/overdue-reminders.json`
5. Open each of the two main workflows → **Settings → Error workflow** → choose **LendLoop Error Workflow**
6. Activate all three workflows

n8n reads secrets from container environment variables. The exported JSON files do not contain secrets. Code nodes need:

- `N8N_BLOCK_ENV_ACCESS_IN_NODE=false`
- `NODE_FUNCTION_ALLOW_BUILTIN=crypto`

Both are already set in `docker-compose.yml`.

Optional: set `SLACK_WEBHOOK_URL` to send notifications to Slack. If it is empty, workflows log a mock notification.

### 6. Quality checks

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build
```

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Next.js | Clerk browser key |
| `CLERK_SECRET_KEY` | Next.js | Clerk server key |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Next.js | Sign-in path |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Next.js | Sign-up path |
| `NEXT_PUBLIC_CONVEX_URL` | Next.js | Convex client URL (`*.convex.cloud`) |
| `CONVEX_DEPLOYMENT` | Next.js / Convex CLI | Local Convex deployment name |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex | Clerk Frontend API URL used by `convex/auth.config.ts` |
| `CLERK_FRONTEND_API_URL` | Convex | Alternate name accepted by auth config |
| `ADMIN_CLERK_USER_IDS` | Convex | Comma-separated Clerk user IDs that become admins |
| `ADMIN_EMAILS` | Convex | Optional comma-separated admin emails, matched server-side |
| `LENDLOOP_HMAC_SECRET` | Convex and n8n | Shared HMAC secret for both directions |
| `N8N_REQUEST_WEBHOOK_URL` | Convex | n8n production webhook for request events |
| `CONVEX_SITE_URL` | n8n | Convex HTTP origin (`*.convex.site`) |
| `N8N_HOST` | n8n | Hostname advertised by n8n |
| `N8N_PROTOCOL` | n8n | `http` locally |
| `N8N_WEBHOOK_URL` | n8n | Public base URL n8n uses for webhooks |
| `N8N_ENCRYPTION_KEY` | n8n | Encrypts n8n credentials at rest |
| `GENERIC_TIMEZONE` | n8n | Schedule timezone, default `UTC` |
| `SLACK_WEBHOOK_URL` | n8n | Optional Slack incoming webhook |

Never commit real values. `.env.example` contains placeholders only.

## Security and data minimization

- **Server-side RBAC.** Every protected Convex query and mutation calls `ctx.auth.getUserIdentity()`, loads the Convex user, and checks ownership or `admin`. Client-supplied user IDs and roles are ignored.
- **Public projection.** `tools.listPublic` returns `{ name, category }` only. It does not return IDs, owner names, emails, descriptions, or condition.
- **Member projection.** Signed-in queries return display names and a Trusted Lender badge. Emails stay in the `users` table and are not returned to the browser.
- **Two-way HMAC.** Convex → n8n and n8n → Convex sign `${timestamp}.${rawBody}` with HMAC-SHA256. Headers are `X-LendLoop-Signature` (`sha256=<hex>`) and `X-LendLoop-Timestamp`. Verification uses a constant-time comparison.
- **Replay protection.** Timestamps must fall within a 300-second window.
- **Idempotency.** Notifications use `notify:<requestId>:<status>:<updatedAt>`. Overdue reminders use `overdue:<loanId>:<YYYY-MM-DD>`. Convex claims the key before n8n sends, so retries do not create a second reminder for the same loan and day.
- **Secrets.** HMAC secrets, Clerk keys, and webhook URLs come from environment variables. Workflow JSON contains no credentials.
- **Retries and errors.** Convex retries n8n delivery with backoff. n8n HTTP nodes retry with backoff. Failed workflow runs go to the error workflow, which logs a sanitized record and reports it to Convex.
- **Automation activity.** Loan views show recent automation events such as “Notification sent” or “Reminder sent”.

## What I would change for production

- Put n8n behind TLS and a private network path, and rotate the HMAC secret with overlapping verification keys.
- Send real email through a provider with bounce handling, instead of mock logs or a single Slack webhook.
- Add Convex rate limits on request creation and HTTP endpoints.
- Store an audit log for admin removals and trusted-lender changes.
- Use a custom Clerk domain, production Convex deployment, and separate secrets per environment.
- Add end-to-end tests for the borrow → approve → return path against a Convex preview deployment.
