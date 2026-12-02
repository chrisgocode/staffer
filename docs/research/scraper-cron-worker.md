# Can the holiday scraper run as a Cron Worker, in Python or TypeScript?

Research for [#54](https://github.com/chrisgocode/staffer/issues/54). Researched 2026-12-02. This file reports facts and trade-offs; it does not pick a language.

Every claim is tagged with where it comes from:

- **[doc]**: a Cloudflare (or library) primary source, linked inline. Page dates are the `dateModified` the page reported on 2026-12-02.
- **[measured]**: run locally on 2026-12-02 against the live `https://www.bu.edu/reg/calendars/` page (205,676 bytes, 14 parsed tables, about 726 cells). Machine: Intel i7-7700T @ 2.90 GHz, Node 24.21, CPython 3.13.5, Pyodide 314.0.8 (Python 3.14.2), wrangler 4.170.0. Cloudflare's production CPUs are different, so treat these as order-of-magnitude numbers, not as what Cloudflare will bill.
- **[inference]**: my reasoning from the above. Not verified.

## Summary

| Question | Answer |
|---|---|
| Can it run as a Cron Worker at all? | Yes, in either language. Both have a documented `scheduled` handler. |
| Python Workers | Pure-Python PyPI packages such as BeautifulSoup are supported. `requests` is not documented; outbound HTTP goes through JS `fetch`, or possibly `httpx`. Deploy is `uv run pywrangler deploy`. |
| TypeScript | HTMLRewriter (built in), linkedom (`linkedom/worker`) or a small regex/string extractor all work. linkedom and HTMLRewriter ran in local `workerd`. |
| Free plan, 10 ms CPU | **The current approach does not fit.** Parsing the full page took 6–37 ms (warm) and 70–170 ms (cold) in Node, and 118–256 ms in Pyodide [measured]. Only a "cut the page down, then regex" TS parser came in under 10 ms (about 0.4 ms warm, 1.6 ms cold) [measured]. |
| Paid plan | 15 min CPU and 15 min wall time per cron invocation for intervals of 1 hour or more. Either language fits easily. |
| Failure alerting | No built-in "cron failed" email. Options: Workers Logs plus a Monitor (email), Issues plus a webhook automation, a Tail Worker (Paid only), or send email or a webhook from the Worker's own `catch`. |
| On-demand run | Locally: `wrangler dev` (or `pywrangler dev`) and `curl /cdn-cgi/local/scheduled`. In production there is no documented "run now" button, so add a secret-protected `fetch` handler that calls the same code. |

**Side finding [measured]:** on today's page, the existing `parser/main.py` finds **0 holidays and 0 semesters**. The BU tables now put the month and the day in separate cells: rows are `SEP | 2 | Classes Begin…`, with a 2-cell `7 | Labor Day Holiday…` when the month repeats. The parser expects `"Month D"` in the first cell. `main()` only logs a warning when nothing is found and exits 0, so the current GitHub Action would pass without uploading anything. I did not check whether the page changed recently or the parser was already out of date. This matters for the port (the parsing logic needs rewriting either way) and for alerting (see "Treat 'found nothing' as a failure" below).

## 1. Python Workers

**Runtime.** "Workers written in Python are executed by Pyodide", which is CPython compiled to WebAssembly, running inside a V8 isolate [doc, [how Python Workers work](https://developers.cloudflare.com/workers/languages/python/how-python-workers-work/), 2026-07-09].

**Maturity.** No fetched page labels Python Workers as beta or GA. The [overview](https://developers.cloudflare.com/workers/languages/python/) (2026-09-17) has no beta banner and calls it "a first-class Python experience." The December 2025 blog post [Python Workers redux](https://blog.cloudflare.com/python-workers-advancements/) describes package support as "a reality that's now here" [doc]. The docs also note that older Python versions may suffer "higher latency or CPU time usage" [doc, how it works].

**Packages.** "Python Workers support pure and PyEmscripten Python packages on PyPI. Additionally, Python Workers support packages that are included in Pyodide" [doc, [packages](https://developers.cloudflare.com/workers/languages/python/packages/), 2026-09-18]. `beautifulsoup4` and `soupsieve` are pure Python, so they fall under that rule. Pyodide 314.0.8 also ships `beautifulsoup4 4.14.3` and `soupsieve` prebuilt, and the walk in section 4 ran on them [measured]. `lxml` is a C extension. Whether it is available is untested, but `html.parser` needs nothing extra.

**`requests` and `fetch`.** No Cloudflare page says whether the synchronous `requests` library works, and none gives an outbound-HTTP example in Python. The [FFI page](https://developers.cloudflare.com/workers/languages/python/ffi/) documents calling JS APIs through the `js` module. The blog shows `from js import fetch` and benchmarks cold starts with `httpx` imported [doc]. **[inference]:** plan to replace `requests.get`/`requests.post` with `await fetch(...)` through `js`, or with `httpx`'s async client. Both need `async def`. Verify this with `pywrangler dev` before committing to it.

**Tooling** [doc, [overview](https://developers.cloudflare.com/workers/languages/python/), [packages](https://developers.cloudflare.com/workers/languages/python/packages/)]:

- Needs uv **and** Node. Scaffold with `uvx --from workers-py pywrangler init`. Run locally with `uv run pywrangler dev` and deploy with `uv run pywrangler deploy`. "Your dependencies will get bundled with your worker automatically on deployment."
- `pyproject.toml` lists runtime deps in `dependencies` and `workers-py` and `workers-runtime-sdk` under `[dependency-groups] dev`. The example uses `requires-python = ">=3.13"`. Today's `parser/pyproject.toml` says `>=3.12`.
- The overview says "You must add the `python_workers` compatibility flag," but the wrangler example on the how-it-works page omits it. Add it explicitly to be safe.
- `python-dotenv` would no longer be needed: secrets arrive on `env` (bindings are accessed as `self.env.X` [doc, examples, FFI]).

**Cron handler shape** [doc, [Python examples](https://developers.cloudflare.com/workers/languages/python/examples/), [cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)]:

```python
from workers import WorkerEntrypoint

class Default(WorkerEntrypoint):
    async def scheduled(self, controller, env, ctx):
        # All four parameters are required (unlike fetch(self, request)).
        ...
```

**Cold start and CPU.** At deploy time Cloudflare runs the entry module and its top-level imports, then snapshots WebAssembly memory. Requests restore that snapshot, "avoiding expensive initialization time" [doc, how it works]. The blog gives a mean cold start of 1.027 s with `httpx`, `fastapi` and `pydantic`, and about 10 s without snapshots [doc]. No page says whether snapshot restore or Pyodide startup counts toward the CPU limit. **[inference]:** importing `bs4` at top level moves its import cost (363 ms in Pyodide [measured]) into the snapshot. The parse itself still runs per invocation, and that is what section 4 measures.

## 2. TypeScript

**HTMLRewriter** [doc, [HTMLRewriter](https://developers.cloudflare.com/workers/runtime-apis/html-rewriter/)]. It is built in and streaming, with no DOM tree and no parent or sibling access. The selector subset has no `,` lists, so you register `h2`, `h3` and `h4` separately. Text arrives in chunks: "text chunks are not the same thing as text nodes", so you concatenate until `lastInTextNode`. Finding the "nearest preceding heading" and rebuilding rows and cells takes a hand-written state machine using `element()`, `text()` and `onEndTag()`. I built one and ran it in local `workerd` on a `new Response(html)` inside a `scheduled` handler. It produced the same 14 tables and 726 cells as the DOM parsers [measured]. The docs only show `transform()` on a response that is returned to the client, not one consumed inside a handler. It worked in that position locally.

**linkedom.** The README says the `linkedom/worker` export "works with deno, Web, and Service Workers, and it's not strictly coupled with NodeJS" [doc, [README](https://github.com/WebReflection/linkedom)]. `import { parseHTML } from 'linkedom/worker'` bundled and ran under wrangler 4.170 / `workerd` with no extra flags [measured]. It supports `querySelectorAll` (css-select) and `textContent`, so a port can mirror the BeautifulSoup structure closely.

**cheerio 1.2.0.** The docs say "Cheerio runs on Node.js 22.19 or later". It depends on `undici` and has `browser` and `slim` exports [doc, [cheerio docs](http://cheerio.js.org/docs/intro/), package.json]. No source says it runs on Workers. Untested in `workerd`. It was also the slowest TS parser in section 4.

**nodejs_compat.** On by default for compatibility dates from `2026-08-04` [doc, [Node.js compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/)].

**How well they handle the BU tables [measured, plus inference].** Every parser gets the cells right. The hard part is the page's logic, which is the same in any language. The month lives in its own cell and is only present when it changes, so the parser must carry the month forward. Semester headers are `<th colspan>` rows. The year headings are collapsible `<h3>` elements, and today the 2026–2027 tables sit under the `2027-2028` heading, so "nearest previous heading" gives the wrong academic year for them.

## 3. Cron Trigger limits

[doc, [limits](https://developers.cloudflare.com/workers/platform/limits/) 2026-11-25, [pricing](https://developers.cloudflare.com/workers/platform/pricing/) 2026-11-18, [cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/) 2026-11-18]

| | Free | Paid |
|---|---|---|
| CPU per Cron Trigger invocation | **10 ms** (same as HTTP) | 5 min (30 s default) for intervals under 1 h; **15 min** for intervals of 1 h or more |
| Wall time per cron invocation | 15 min | 15 min |
| Cron Triggers per account | 5 | 1,000 |
| Subrequests per invocation | 50 | 10,000 |
| Memory per isolate | 128 MB | 128 MB |
| Worker size (uncompressed) | 64 MiB ("no compressed size limit") | 64 MiB |
| Startup time | 1 s | 1 s |

- Network waits do not count: "Waiting on network requests (such as `fetch()` calls …) does **not** count toward CPU time" [doc, limits]. Fetching BU and posting to Convex is free in CPU terms. Only parsing counts.
- Exceeding the limit gives error 1102 "Worker exceeded resource limits" and the outcome `exceededCpu` [doc, limits].
- Cron Triggers use five fields, **UTC**, plus Quartz-style `L`, `W` and `#` [doc, cron triggers]. `0 0 1 1,7 *` (00:00 UTC on 1 Jan and 1 Jul, the current schedule) is not a documented example, but both fields accept `,` lists [inference]. It was accepted by `wrangler dev` and invoked locally with `cron=0 0 1 1,7 *` [measured].
- Trigger changes "may take several minutes (up to 15 minutes) to propagate", and invocations "can be missed until propagation completes" [doc].
- The docs do not say whether failed cron invocations are retried. `controller.noRetry()` exists but its production behaviour is not described [doc].
- The paid plan is billed as Standard usage. Two invocations a year are negligible. The paid plan's own minimum price was not checked here.

## 4. Does parsing fit in 10 ms? [measured]

All runs used the same saved copy of the live page. "Walk" means: parse, then for each `<table>` take the nearest preceding `h2`/`h3`/`h4`, and for each `<tr>` take the trimmed text of every `td`/`th`. That is the DOM work the real scraper does. CPU is `process.cpuUsage()` in Node and `time.process_time()` in Python. "First" is the first call in a fresh process, the closest to a twice-a-year cold isolate. Median and min are over 15–30 repeat calls.

| Implementation (full 206 KB page) | First | Median | Min |
|---|---|---|---|
| CPython 3.13 + bs4 `html.parser`, walk | 81 ms | 65 ms | 59 ms |
| CPython, actual `scrape_calendar()` (bs4, `html.parser`) | 172 ms | 93 ms | 70 ms |
| **Pyodide 314 (Python Workers' runtime) + bs4, walk** | **256 ms** | **157 ms** | **118 ms** |
| Node + linkedom, walk | 114 ms | 17 ms | 9 ms |
| Node + node-html-parser, walk | 71 ms | 14 ms | 6 ms |
| Node + cheerio, walk | 173 ms | 37 ms | 18 ms |

Local `workerd` (wrangler 4.170 `dev`), wall time of a `fetch` with the HTML bundled as a text module, minus a no-op request (median 13.5 ms), 25 requests each:

| Implementation in `workerd` | Median wall, minus no-op |
|---|---|
| HTMLRewriter state machine | ~60 ms |
| `linkedom/worker` | ~20 ms |

Cutting the page down first: `html.slice(indexOf('<article'), indexOf('Past Academic Calendars'))` keeps 27.6 KB, the current calendar only:

| Implementation (27.6 KB slice) | First | Median |
|---|---|---|
| Node + linkedom | 62 ms | 8.4 ms |
| Node + regex row/cell extraction | **1.6 ms** | **0.35 ms** |
| CPython + bs4 | n/a | 22 ms |

Reading:

- **Python Workers on Free: no.** The Pyodide parse alone is 12–25× the limit. Snapshots remove import cost, not parse cost [inference]. Even CPython on a desktop, which is faster than Pyodide, takes 22 ms on the cut-down page.
- **TypeScript with a DOM parser on Free: borderline to no.** Warm medians of 6–17 ms are near the line, and a cold, twice-a-year isolate will not be warm. The first calls took 70–170 ms. HTMLRewriter was not faster in local `workerd`: per-chunk JS callbacks over 700+ cells cost more than linkedom's tree build.
- **TypeScript with slice plus regex: fits, with headroom**, at about 1.6 ms cold on this machine. The cost is a hand-rolled parser that is more fragile to markup changes.
- **Any approach on Paid** (15 min CPU): fits by about four orders of magnitude.
- Caveat: Cloudflare measures CPU on its own hardware and does not document any burst allowance. The only way to know for sure is to deploy a test Worker and read the outcome (`ok` vs `exceededCpu`) in Cron Events or Workers Logs [inference].

## 5. How failures surface

| Mechanism | Plan | What it gives | Source |
|---|---|---|---|
| **Cron Events** (dashboard: Worker > Settings > Trigger Events > View events) | All | "stores the 100 most recent invocations", with status. The first failed `ctx.waitUntil` is "recorded as the status". New Workers can take up to 30 min to show events. Viewing only, no alert. | [cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/), [scheduled handler](https://developers.cloudflare.com/workers/runtime-apis/handlers/scheduled/) |
| **Workers Logs** (`[observability] enabled = true`) | Free and Paid | Invocation logs, including a `cf-worker-event` entry for each cron run, plus `console.*` output and uncaught exceptions. Free: 200,000 events/day and 3-day retention per the Workers Logs page. The new Observability pricing (effective 2026-12-01) instead says Free gets 0.5 GB/day and 7-day retention and that Cloudflare "stops ingesting new data" at the limit. The two pages disagree; the newer pricing page probably wins. | [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) 2026-11-30, [Observability pricing](https://developers.cloudflare.com/observability/pricing/) 2026-11-11 |
| **Monitors** (Alerts > Monitors) | "All plans can use webhooks". Up to 20 email recipients. Whether Free can query the Workers Logs dataset is not stated. | SQL threshold or anomaly alerts on log datasets, with **email** delivery. A monitor on "error-level log from this Worker" or "no success log in N days" would replace the GitHub failure email. | [Monitors](https://developers.cloudflare.com/notifications/monitors/) |
| **Issues** | All Workers accounts, open beta, "free to use during the beta period" | Groups uncaught exceptions, failed invocations and error logs. Cron is not mentioned explicitly. Automations go to a webhook, chat, incident tool or coding agent, **not email**. | [Issues](https://developers.cloudflare.com/workers/observability/issues/), [automations](https://developers.cloudflare.com/workers/observability/issues/automations/) |
| **Tail Worker** | **Paid only** | A second Worker gets each invocation's `outcome`, `exceptions` and `logs`, and can POST to any webhook. | [Tail Workers](https://developers.cloudflare.com/workers/observability/logs/tail-workers/) |
| **Built-in Notifications** | n/a | No Workers or Cron failure notification type is listed. The last ~30% of that long page was only machine-summarised when read. | [Platform notifications](https://developers.cloudflare.com/notifications/notification-available/) |
| **Self-report from the Worker** | Free: email only to verified destination addresses | Wrap the run in `try`/`catch` and, on error, `env.EMAIL.send({...})` through a `send_email` binding, or POST to a webhook such as a GitHub `repository_dispatch` or a chat webhook. Needs a sender domain set up with Email Service. | [send email from Workers](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/), [Email Service pricing](https://developers.cloudflare.com/email-service/platform/pricing/) |

**Treat "found nothing" as a failure [inference, from the side finding].** Today's scraper exits successfully with 0 rows. Whatever alerting is chosen only fires on an exception or an error log, so the Worker should throw (or `console.error`) when it finds zero semesters or holidays. It should also throw when a Convex POST is not 2xx. An `exceededCpu` kill on Free surfaces as a failed invocation in Cron Events and Workers Logs, not as an exception your code can catch.

## 6. Running on demand without GitHub Actions

- **Locally**, documented [doc, [cron triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/), [example](https://developers.cloudflare.com/workers/examples/cron-trigger/)]: start `wrangler dev` (or `uv run pywrangler dev`), then `curl "http://localhost:8787/cdn-cgi/local/scheduled?cron=0+0+1+1,7+*"`. Add `&format=json` to get `{"outcome":"ok","noRetry":false}` and `&time=<ms>` to set `controller.scheduledTime`. The older `--test-scheduled` flag exposes the same route. With wrangler 4.139 or later there is also a Local Explorer "Trigger" button and `POST /cdn-cgi/local/explorer/api/local/scheduled?worker=<name>`. Local dev does not run crons on its own schedule. All of this worked with wrangler 4.170 [measured]. With `wrangler dev --remote` or real secrets in `.dev.vars`, a local run really uploads to Convex, so point it at a dev deployment.
- **In production**, no documented way exists to fire a deployed Worker's cron from the dashboard; the only "Trigger" button is in Local Explorer [doc]. Two common patterns [inference]:
  1. A `fetch` handler that calls the same `run(env)` function only when `Authorization: Bearer <RUN_SECRET>` matches a Worker secret, and returns 404 otherwise. Calling it bills a normal request under the same CPU limit, so this also tests the Free-plan CPU fit.
  2. A temporary extra cron expression (Free allows 5 per account) deployed, observed and removed. Clumsy, and propagation takes up to 15 min.
- `workers_dev = false` or a route-less Worker removes the public URL if option 1 is not wanted.

## Trade-off summary (no recommendation)

| | Python Worker | TypeScript Worker |
|---|---|---|
| Reuse of `parser/main.py` | Highest: BeautifulSoup code carries over, HTTP calls become async `fetch`/`httpx` | Rewrite, though the date logic is small |
| Free-plan CPU (10 ms) | Does not fit (118–256 ms parse in Pyodide) | Fits only with slice plus string/regex parsing; DOM parsers are borderline to over |
| Paid-plan CPU | Fits | Fits |
| Tooling in CI | uv plus Node; `pywrangler deploy` | Node or Bun; `wrangler deploy` (matches the repo's existing JS toolchain) |
| Documentation gaps | Beta/GA status, `requests` support, how snapshot restore is billed | cheerio on Workers; HTMLRewriter used on non-returned responses (works locally) |
| Either way | The parser needs fixing for the month/day split cells and the year-heading mismatch | same |

## Method notes

- The scripts (bs4 walk, Node walk over linkedom, cheerio and node-html-parser, Pyodide walk, and a `workerd` Worker with HTMLRewriter and linkedom) were throwaway and are not committed. Rerun by fetching the page once and timing as described in section 4.
- Fetch agents read the Cloudflare pages on 2026-12-02. One page could not be read: `/workers/languages/python/packages/fetch/` returned 404.
