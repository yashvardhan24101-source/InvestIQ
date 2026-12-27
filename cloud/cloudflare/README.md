# Cloudflare scheduled health worker

This is an optional, free-plan scheduled health check, not a continuous worker and not an order executor. It runs once per minute and writes a disabled status to Neon. It fails closed when any market provider is enabled. No public HTTP endpoint is exposed.

After signing in to a Cloudflare Workers Free account, install dependencies in this directory (`npm install`), authenticate Wrangler, set `DATABASE_URL` as a Wrangler secret (`npx wrangler secret put DATABASE_URL`), and deploy (`npx wrangler deploy`). Use a dedicated least-privilege Neon role allowed only to update worker_health. Never commit the connection string. Verify the dashboard's Cron Events and database heartbeat. Free limits and schedule delivery apply; no prompt execution guarantee is made. An approved feed and a separately tested, idempotent order executor are still required.
