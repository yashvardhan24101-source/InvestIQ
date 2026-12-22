# InvestIQ post-launch QA

All four browser suites passed against the local server in isolated sessions at 375 px with touch emulation and at 1366 px desktop width. Each suite starts on the landing page and follows Launch app. The core suite counted 126 mobile clicks and 122 desktop clicks. These are actions, not unique controls.

| Pages | Exercised flows |
| --- | --- |
| Dashboard, My money, Fund explorer, Watchlist | Search, keyboard shortcuts, section navigation, jump links, fund selection, sorting, chart periods and styles, full screen, explain, simulated price outage and retry, watchlist persistence, floating chat follow-up and refresh |
| Ask AI, Analyzer, Compare records, Check a claim, Portfolio X-Ray | Sample PDF and PNG extraction, text review, comparisons, validation, portfolio transfers, stock filtering, questions and explanations |
| What if, Decisions, Cost review, Time machine, Practice portfolio, Calculators, Trading simulator | Scenario inputs, invalid transactions, historical replay, fees, SIP totals, quote expiry, limit and stop tickets, cancellation, reset |
| Activity, Track a SIP, Calendar, Journal, Learn | Periods, SIP case updates and reminders, calendar and journal edits, outcome reviews, quizzes, language and level selection |
| Sign in, Register, Library, Alerts | Guest prompts, username login and registration, password visibility, logout, alert edits, chat and portfolio save, restore and delete using simulated account responses |

Separate tests passed for ticket availability, historical replay, account isolation and reminders, simulated broker data, stale-price rejection and background order execution. No real orders or real account changes were used.

Coverage excludes physical hardware, non-Chromium browsers, live broker and OAuth connections, microphone capture, external destinations and live notifications. Repeated rows were sampled. This is workflow coverage, not a guarantee that every dynamic control or failure mode was exercised.

## Rerun

Start InvestIQ on port 8765. From the InvestIQ folder install test dependencies with `npm ci --prefix .qa`, then use `node .qa/node_modules/playwright/cli.js install chromium` or set QA_BROWSER to a compatible Chromium executable. Run `npm test --prefix .qa`. For the Python checks use the Python environment in Start InvestIQ.cmd with verify_replay.py, verify_accounts.py, verify_paper.py and verify_upstox_paper.py.

## Live connection follow-up

- Chrome at 375 px and 1366 px confirmed access to the computer microphone using Check microphone. The local English option transcribed a generated spoken question, “What is a mutual fund?”, through the Chrome audio capture path at both sizes. Browser dictation did not return a usable transcript in this environment. No physical phone or human speech was tested.
- With the app open on the local server, both widths displayed fresh Yahoo Finance quotes, an active monitor and the Upstox connection form. Credentials are configured separately on each machine.
- On a separate instance using temporary simulator accounts and actual Yahoo Finance data, both sizes bought one virtual ADANIENT share at ₹2,267.90, queued a buy limit and a sell stop loss at ₹2,267.89, then closed the simulator. Both filled at ₹2,266.70 in each account. Reopening confirmed trade history. Independent engine tests also observed sell limit fills. No broker orders.
- Simulated Google authorization, cancellation, callback, session creation and dashboard redirect passed on both sizes in an isolated instance. Provider identities were simulated. 
- Additional checks use Chrome. Run node .qa/live-status.cjs for local device permission and provider status, node .qa/voice.cjs for generated speech, and verify_oauth_ui.py with the app Python environment for isolated callback tests. During market hours verify_live_ui.py and verify_live_paper.py use temporary books. Price triggers depend on market movement.
