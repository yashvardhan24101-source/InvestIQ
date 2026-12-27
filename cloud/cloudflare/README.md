# InvestIQ fictional market worker

Cloudflare Workers Free runs the scheduled handler every 15 minutes. The handler calls a restricted Neon function that scans eligible pending orders against missed one-minute fictional price ticks. A successful run also updates the production worker heartbeat in Neon.

Apply the synthetic market migration before deploying the worker. The Cloudflare secret must use the dedicated worker role with permission to execute the processing function. The worker uses no exchange data and has no public routes.