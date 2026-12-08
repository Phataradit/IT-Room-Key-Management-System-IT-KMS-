# Vercel Firewall Rate Limit — Credentials Login

> [!NOTE]
> No live Vercel Firewall rule has been applied yet. Review this runbook and approve staging in **log** mode first before enforcing **rate_limit (HTTP 429)** in production.

## Target Endpoint & Policy

- **Project:** `it-room-key-management-system-it-kms` (`prj_lGBlZ6jvFkTAz3IMAJCt6qY0uQy0`)
- **Rule Name:** `Rate limit credentials login`
- **Conditions (AND):**
  - `method == "POST"`
  - `path == "/api/auth/callback/credentials"`
- **Rate Limit Configuration:**
  - **Window:** `60` seconds (`fixed_window`)
  - **Limit:** `60` requests per `ip`
  - **Rationale:** Allows a full classroom of students behind a shared college NAT IP to sign in simultaneously while stopping automated brute-force bursts at the Vercel edge before reaching Next.js functions or PostgreSQL.

## Staged Rollout Steps

### Stage 1 — Stage in `log` Mode (Zero Blocking)

Via Vercel CLI (from `it-kms`):

```bash
vercel firewall rules add "Rate limit credentials login" \
  --condition '{"type":"method","op":"eq","value":"POST"}' \
  --condition '{"type":"path","op":"eq","value":"/api/auth/callback/credentials"}' \
  --action rate_limit \
  --rate-limit-window 60 \
  --rate-limit-requests 60 \
  --rate-limit-keys ip \
  --rate-limit-action log \
  --yes

vercel firewall diff
vercel firewall publish
```

Or via Vercel Dashboard:
1. Open **Project -> Firewall -> Configure -> + New Rule**.
2. Set **If**: `Method` equals `POST` **AND** `Request Path` equals `/api/auth/callback/credentials`.
3. Set **Then**: `Rate Limit`, Key = `IP`, Window = `60s`, Limit = `60`, Exceeded Action = `Log`.
4. Save and **Publish** changes.

### Stage 2 — Monitor Classroom Traffic

Inspect matches in Vercel Firewall Traffic before enforcing:
- Dashboard: `https://vercel.com/it-kms/it-room-key-management-system-it-kms/firewall/traffic`
- CLI: `vercel firewall traffic list --since 24h --json`

Confirm normal concurrent classroom logins do not exceed `60 req / 60s / IP`.

### Stage 3 — Enforce `rate_limit` (HTTP 429)

Update the rule's exceeded action from `log` to `rate_limit` (returns HTTP `429`, which `app/login/login-form.tsx` maps to `"มีการพยายามเข้าสู่ระบบมากเกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง"`):

```bash
vercel firewall rules update "Rate limit credentials login" \
  --action rate_limit \
  --rate-limit-window 60 \
  --rate-limit-requests 60 \
  --rate-limit-keys ip \
  --rate-limit-action rate_limit \
  --yes

vercel firewall diff
vercel firewall publish
```

## Periodic Cleanup Cron

`LoginAttempt` rows used by the database-backed progressive delay (`lib/auth/login-delay.ts`) should be pruned periodically (retention: 30 days) by calling:

- `GET` or `POST` `/api/cron/cleanup-auth-attempts` with header `Authorization: Bearer $CRON_SECRET` (daily schedule recommended).
