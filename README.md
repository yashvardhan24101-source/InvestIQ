# InvestIQ

Investment research, fund comparisons and paper trading with local accounts and optional Google sign-in.

## Hosted preview

[Open the hosted trading simulator](https://investiq-zeta-flame.vercel.app/#trading) and create an InvestIQ username to start with ₹1 lakh in virtual cash. The SIM symbols, companies, and prices are fictional. The background worker checks pending limits and sell stop losses every 15 minutes, even with the browser closed. Refresh the simulator to see fills and holdings. Neon stores the hosted practice accounts and order history.

The other hosted research tools use a dated snapshot of fund and stock figures. Use sample documents on the public site. The local edition supports the full research index, optional Google sign-in, and private broker data.

## Quick start

Use Python 3.12 in a virtual environment. Run the following commands in the repository root.

```sh
python -m pip install -r requirements.txt
python update.py
python launch.py
```

The first refresh needs network access. Check status.json for any failed sources before using the dashboard. Downloaded financial records, third-party evaluation datasets, model weights and user credentials are excluded from version control. The refresh downloads the MiniLM encoder. The optional SmolLM reranker falls back to retrieval if its files are absent. Accounts and protected secrets stay on the host machine.


## Connected workflows

Run Start InvestIQ.cmd and open http://127.0.0.1:8765/#overview. Guest investigations, reminders, simulations and lessons last until reload. Sign in before starting to retain activity. Signing in switches to the account workspace without importing guest activity. Activity > Clear my data removes saved financial data for the current profile and keeps the login. Saved profile records are readable by anyone with access to the local database.

* Try "My Groww SIP was debited but is missing" on Home. Review each answer, draft a request, set a check date and log replies. No message is sent. Status is user-reported.
* Analyze up to two images or PDFs (30 pages total), check OCR and personal details, and compare reviewed pages. Link lookup uses indexed URLs only. Paste other text manually. Browser speech recognition may use an external service. Warning signs use text patterns and cannot verify identities.
* My Money > Time machine and Explore > Practice portfolio use common historical NAVs. Enter opening market values on the starting date. Each later amount changes units at the next common observation. The first observation includes any transactions on that date. Stress tests apply the same fall to all invested assets. Only covered funds contribute to disclosed holdings.
* Compare scenarios using illustrative assumptions. The decision tool compares user-entered cash flows. Verify loan terms, taxes and costs separately. Learn offers six short quizzes and translated opening definitions. Briefings and calendar reminders appear inside the app.
* Run verify_replay.py for synthetic historical return checks and verify_accounts.py for isolated profile and concurrent-write checks.

## Sign in with Google

Username and password work without provider credentials. Configure Google OAuth as a web application using its developer console. The approved callback must match the InvestIQ origin exactly:

- Google: `http://127.0.0.1:8765/api/account/oauth/google/callback`

Set `INVESTIQ_GOOGLE_CLIENT_ID` and `INVESTIQ_GOOGLE_CLIENT_SECRET` in the environment that runs `server.py`. Install the dependencies from `requirements.txt`. If using `http://localhost:8765`, set `INVESTIQ_OAUTH_ORIGIN` to that origin and register callbacks with the same hostname. Restart the server after configuration. Treat the secrets as server-only credentials.

Provider sign-in creates a separate InvestIQ profile keyed to the provider account ID. Provider tokens are used during sign-in and discarded. Groww and Dhan developer credentials grant broker API access and are outside this sign-in flow.

## Phase 4 · Accounts and monitoring

Use **Sign in → Create local account**. Each username has its own watchlist, saved work and inbox. Guest stars remain browser-local. The account button opens My library and sign-out. A session expires after seven days. This is a loopback application for one Windows user. Account records live in %LOCALAPPDATA%/InvestIQ/personal.sqlite. Passwords use salted scrypt hashes. Anyone with filesystem access to the database could read saved financial records. Keep that file private.

Use **Save portfolio** after calculating an X-Ray or **Save conversation** after getting a response. Saving is explicit. A chat includes its text and cited excerpts. Uploaded files are excluded. Reopen a portfolio to recalculate it for its saved month. Reopened SIP chats retain the last scenario. Attach any private document or X-Ray context again for new questions. To delete a snapshot, use its Delete button.

Star a fund while signed in. Select the bell and **Edit rule**. A NAV threshold applies to either direction between consecutive published observations. Direct-plan TER alerts require a matching fee history. Leave the threshold empty and uncheck fees to pause both. Removing a star ends the rule. Changes after activation appear in the in-app inbox after update.py runs under the same Windows account. The inbox displays the latest 100 events. Open sessions poll once a minute. No email or external messaging is configured.

Run verify_accounts.py to exercise two disposable profiles and synthetic changes against temporary databases. For a manual check of production monitoring without re-downloading data, use update.py --offline.

## Phase 3

Open Analyzer to extract up to two screenshots or one unlocked PDF with up to 30 pages, 10 MB per file. PDF.js and Tesseract.js run in the browser with local English language data. Correct OCR before submitting. Masking covers common identifiers and may miss some formats. Reviewed text goes to the loopback API. Reload to clear temporary tab memory.

The analyzer matches exact PPFAS fund names, plan, date and labeled expense measure. Transfer detected funds into X-Ray and enter current values or monthly contributions separately. X-Ray uses dated security weights, including reported debt instruments, without normalizing missing positions. Matched ISIN exposure differs from net economic exposure where a fund uses hedges. Compare any two funds by summing the smaller weights of shared securities.

Ask AI uses in-tab context for SIP scenarios, document questions and portfolio analysis. Change a rate or time period in a follow-up to compare the two projections. Document search uses lexical matching, MiniLM reranking and local sentence selection. Calculated results and fee explanations use deterministic tools. A new chat clears the current dialogue. The analyzer and portfolio inputs stay available until cleared or reloaded.

## Local web app

Double-click Start InvestIQ.cmd on this PC or run server.py with the bundled Python interpreter. Browse to http://127.0.0.1:8765/ and use /docs for the FastAPI endpoints. The app reads the existing database. Reload the page after a refresh. The watchlist stays in browser storage. The web server binds to loopback and starts separately from the data schedule.

The dashboard shows direct growth plans with 180 or more observations. Chart ranges show available observations only. The fee calculator compares reported total expense ratios for two plans on the same date. SIP scenarios assume month-end contributions and an annual increase on each anniversary.

Ask InvestIQ uses short definitions for introductory questions and local hybrid retrieval for document searches. [SmolLM2-135M-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) ranks candidate excerpts using ONNX next-token scores with a lexical relevance check. The model files are models/smol.onnx and models/smol.json. Excerpts can be incomplete or historical. Inspect the cited publication before relying on it. No provider key is needed. For a portable environment omit .webdeps as well as .deps when reinstalling packages.

Open **clean** for UTF-8 CSV files, **investiq.sqlite** for SQL and embeddings, **chunks.jsonl** for document evidence, and **status.json** for counts and per-source refresh results. The live database is local to this machine. These files support research and development. Check source-specific permissions before redistributing data or using it commercially.

## Use on this computer

From PowerShell in this folder, use the bundled Python interpreter. The local .deps directory contains the additional Windows CPython 3.12 libraries. The two model assets are already cached.

```powershell
$investPython = 'python'
& $investPython retrieval.py "SIP deducted but order missing on dashboard"
& $investPython retrieval.py "exit option period October 2025" --source notice
& $investPython update.py
& $investPython verify.py
```

On another machine, copy the project excluding .deps and __pycache__, install requirements.txt in an isolated Python 3.12 environment and use its interpreter. Run update.py --offline to reuse cached downloads. Use --reindex after changing passage extraction or embeddings and --rebuild-tables after changing numeric parsers. The offline path needs the cached models.

## Data dictionary

| Dataset | Grain and unit | Scope |
| --- | --- | --- |
| nav | AMFI scheme code and ISO valuation date, NAV in INR per unit | Axis, Franklin Templeton and PPFAS history from December 2025. Wider all-fund data starts with a December 15–18, 2026 extract and rolling published NAV snapshots. Dates differ per code. |
| prices | Exchange, session, symbol and series, unadjusted OHLC in INR, reported volume | NSE EQ series and BSE STK records. Initial sessions December 15–18, 2026. These are closing files. Do not assume adjustments for splits or dividends. |
| nifty50 | Current published symbol, company, industry and ISIN | NSE constituent snapshot. Historical membership requires separate dated records. |
| holdings | PPFAS disclosure date, sheet, source row and ISIN | Twelve monthly workbooks at launch. Weight 0.0859 means 8.59%. Only identified securities with numeric weights are included. Excludes cash, subtotals and unparsed weights. Check coverage before calculating overlap. Repeated ISINs can represent different positions. |
| expenses | Date, NSDL scheme ID and plan | PPFAS BER, brokerage, transaction costs, statutory charges and TER in percentage points. 0.52 means 0.52%. Initial dates October 1 through December 17, 2026. |
| rejected | Source, row and reason | Rows outside the coverage period, nonpositive or future NAVs and invalid weights. A row count can include the same observation from multiple downloads. |
| chunks | Passage ID, source, title, page or paragraph, text and vector | Public text only. The JSONL export joins source URL, fetch time and content hash. Vectors are normalized little-endian float32 blobs of 384 values in SQLite. |

Use AMFI code for a particular plan and option. PPFAS sheet names, NSDL codes and AMFI codes are different identifiers. Confirm a mapping before joining. Preserve original percentages and clarify dates. A source fetch date never establishes a financial effective date.

## Example numerical retrieval

```sql
SELECT day, name, plan, option, nav_inr, revisions.url
FROM nav JOIN revisions ON nav.source=revisions.source AND nav.digest=revisions.sha256
WHERE code='122639' ORDER BY day DESC LIMIT 5;

SELECT day, fund, plan, ber_pct, ter_pct, sources.url
FROM expenses JOIN sources USING(source)
WHERE fund LIKE '%Flexi Cap%' AND plan='Direct'
ORDER BY day DESC LIMIT 5;

SELECT scheme, day, instrument, weight_fraction, sheet_row
FROM holdings WHERE isin='INE040A01034'
ORDER BY day DESC;
```

## Document retrieval

In Python, import search from retrieval and pass a question, optional exact source key and result limit. It combines SQLite FTS5 with local [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) embeddings using reciprocal rank fusion. Each result includes text and an evidence locator. Use SQL for precise rates, prices and calculations. Select a source by intent and check the underlying date, plan and issuer before sending evidence to an LLM. The retriever returns candidate evidence and has no built-in legal currency check or automatic answer generator.

Covered documents include the March 2026 SEBI master circular, investor grievance and fraud material, RBI NBFC FAQ and policy-rate snapshot, AMFI expense definitions, Groww, Zerodha and Angel One help pages, a 2025 PPFAS notice, its FY 2025–26 abridged scheme annual report and three factsheets. Some documents are historical. PDF table order and footnotes may be imperfect. Review the original page for high-impact claims. Scanned images without text need separate OCR. Repeated disclosures across months retain separate citations.

## Automatic refresh

Windows task **InvestIQ-Daily-Data** runs update.py at 22:30 local time under the signed-in user. A missed run is configured to start when available. Keep the project and Python paths stable. Use Get-ScheduledTaskInfo -TaskName InvestIQ-Daily-Data to inspect the last result. Disable-ScheduledTask -TaskName InvestIQ-Daily-Data pauses updates. To install on a new Windows machine use schedule.ps1 -Python with the absolute path to pythonw.exe.

The collector rechecks registered URLs, discovers new PPFAS files, extends AMFI history for the three fund houses and checks recent weekday exchange files. Exchange holidays or unpublished sessions can produce HTTP errors. Historical start dates and fixed document links are explicit in collect.py and sources.json. Add new circulars, notices and annual reports to the registry and index_docs.py when issued. Automatic discovery currently covers PPFAS monthly holdings, factsheets and published expense links only.

Each source is validated and committed independently. A failed source can leave earlier evidence in place. Review status.json errors and accepted source timestamps before using values. Failed refreshes return a nonzero status. downloads.json records downloads, sources records accepted inputs, revisions holds prior hashes and raw contains the corresponding bytes. Duplicate NAV dates use the last ingested record per code. CSV exports reflect the database after the run. Concurrent updates are blocked. If spreadsheets are open in Excel, close them before rerunning export.

## Research benchmarks

The evaluation folder stays outside production search. benchmarks.py rebuilds frozen JSONL files from evaluation/raw. Read evaluation/manifest.json for source URLs, row counts and hashes. FinQA and TAT-QA are development questions. ConvFinQA rows are conversations and FinanceBench rows include reference evidence. The FinGPT file is a sample time series for one stock. Financial PhraseBank uses the unanimous subset and carries a noncommercial share-alike license, reproduced in PhraseBank-license.txt. Keep evaluation material separate from commercial use pending license review. These sets do not establish accuracy for Indian investment questions.

## Checks

verify.py tests database integrity, numeric constraints, reference anchors, export consistency, normalized vector shape and five English retrieval examples. These are smoke tests. The proposed 200-case Indian benchmark and bilingual review in the PRD are future work.


### Trading simulator

Open Explore → Trading simulator. On first visit, the server imports any existing browser book into personal.sqlite. Guest books are accessed with a persistent browser cookie. Signed-in books belong to the InvestIQ account. Reopen the same browser origin to migrate old pending orders. Orders persist after logout or closing the browser. Reset clears the selected book and all pending orders.

The background worker runs inside server.py and resumes at server start. Keep the computer awake, online and the server running. It checks pending virtual orders about every five seconds during regular NSE hours. The screen refreshes every 15 seconds. This is polling, so moves between checks or during downtime may be missed. Stale quotes over 60 seconds old, missing quotes and closed markets pause fills. Limits reserve cash or shares. A sell stop-market order can fill below its trigger. No broker orders, fees, corporate actions or exchange matching are implemented.

Use Connect Upstox and a read-only Analytics Token from https://account.upstox.com/developer/apps under Analytics. The server validates the token using the Upstox v2 full market quotes endpoint and stores it protected by Windows DPAPI under the current Windows account. One data connection serves all profiles of this single-user local server. A saved token takes precedence over the optional INVESTIQ_UPSTOX_TOKEN environment variable. Replace expired tokens with Update Upstox token. Never put tokens in chat, logs or source control. If broker data fails, execution waits for fresh broker quotes. Without a token, Yahoo Finance supplies potentially delayed quotes. With Upstox connected, five-minute candles come from Upstox v3 intraday or historical data. A forming candle uses sampled quote prices until its official OHLC arrives, so it may miss intermediate highs or lows. Outside market hours, check the chart date as it can lag the quote. When both Upstox candle endpoints are empty the chart shows the labelled daily NSE archive. Yahoo Finance is used only without a configured broker.

Run python verify_paper.py for isolated background and restart tests, and node verify_trading.cjs for UI checks.

## Voice input

On the dashboard, select the microphone and choose **On-device English**. Wait until the dialog says Listening before speaking. Pause at the end or choose Stop listening, then check the text and send it. The 42 MB Vosk English model loads from the InvestIQ server on demand. Recognition runs in the browser. **Check microphone** opens and releases the input without storing audio. **Browser dictation** is optional and may send audio to your browser’s speech provider.

