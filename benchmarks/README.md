# Pocket+ performance measurements

Compared with `25a0cda` on Linux, Intel i7-7700T, Bun 1.4.3 and headless Chromium 159.0.8154.6. These are local measurements with synthetic accounts. Production traffic, physical phones and Cloudflare edge latency were outside the test. Raw timings are in [samples.json](samples.json).

## Isolated operations

| Median time | Before | After | Speedup |
| --- | ---: | ---: | ---: |
| Approval queue, 112 requests | 39.81 ms | 11.69 ms | 3.41× |
| Calendar roster data, 28 events | 10.82 ms | 6.99 ms | 1.55× |
| My signup data, 9 requests | 0.807 ms | 0.538 ms | 1.50× |
| Five-day layout, 100 shifts | 1.285 ms | 0.085 ms | 15.1× |
| Five-day layout, 500 shifts | 30.8 ms | 0.3 ms | 103× |
| Five-day layout, 1,500 shifts | 274.7 ms | 0.9 ms | 305× |

The server benchmark calls authenticated Convex functions through convex-test. It seeds 24 students, one published shift per student and 28 events with four confirmed and four pending requests each. It includes the in-memory database and function execution, excluding network latency and seeding. For the same 28 events, replacing complete public signup records with scheduled first names reduced serialized UTF-8 JSON from 61,569 to 2,017 bytes. The compact calendar and agenda skip this query altogether. My signups fell from 3,654 to 1,460 bytes. Approval responses stayed at 48,840 bytes.

The browser benchmark runs the minified layout module in Chromium. It measures the calculation only, excluding React, DOM layout and paint. Shifts occupy ten adjacent hourly blocks per day with equal numbers of simultaneous staff. The largest two cases are stress tests. Timings below one millisecond are approximate given browser timer resolution. The column checksums match at every size.

### Reproduce

From the PR checkout with dependencies installed, run the following in Bash. This copies the benchmark into an isolated snapshot of the baseline and shares installed dependencies. No deployment credentials are needed.

```sh
bunx playwright install chromium
baseline=$(mktemp -d)
git archive 25a0cda | tar -x -C "$baseline"
ln -s "$PWD/node_modules" "$baseline/node_modules"
mkdir -p "$baseline/benchmarks"
cp benchmarks/pocket.test.ts "$baseline/benchmarks/"
for run in 1 2 3; do
  (cd "$baseline" && BASELINE=1 bun test ./benchmarks/pocket.test.ts)
  bun test ./benchmarks/pocket.test.ts
done
```

Pool the three sets of 11 samples per revision and take the median of 33. Each process discards two server and four browser warmups. Each 100-shift sample averages 20 calculations. Browser checks overlapped some benchmark runs on the same host, so allow for timing noise.

## Events navigation

| View | Before | After | DOM elements before → after |
| --- | ---: | ---: | ---: |
| Student phone | 164.9 ms | 155.5 ms | 303 → 303 |
| Admin phone | 167.4 ms | 155.3 ms | 664 → 378 |
| Student desktop | 172.9 ms | 180.4 ms | 555 → 537 |
| Admin desktop | 205.4 ms | 203.7 ms | 664 → 646 |

These are coarse Playwright visibility timings. The desktop student median increased 7.5 ms. Small differences include polling, scheduling and server variance. There is no evidence of a site-wide 100× improvement. The decoded JavaScript resource total was almost unchanged, up 105 bytes for students and 425 bytes for admins.

Both runs used a production Next build, a local anonymous Convex backend and mock Google sign-in. Seed 12 upcoming events on consecutive days, then navigate each authenticated role to Events eight times in the same browser context. Discard the first navigation. Wait for the first visible exact match for the first title, then wait 350 ms for DOM and resource counts. The ready estimate is performance.now() minus that settle interval. The raw data records decoded resource sizes for URLs containing .js. Screen sizes were 375 × 667 and 1280 × 800 CSS pixels.

With the same schedule fixture, the editor mounted 1,776 elements before on each viewport. After rendering only the active layout it mounted 1,102 on the phone and 820 on desktop. Counts depend on roster size. The fixture used seven shifts across three named students on a shared local test roster. These counts describe DOM size, not elapsed time.

### Navigation capture

Use the existing local E2E setup with `bun run build` and `bun run start` on the test port. The following temporary test runs against either revision. Use the existing Playwright fixtures and set E2E_BASE_URL, E2E_GOOGLE_ISSUER and STAGE for each run. Create /tmp/perf before capturing. Remove the temporary test after the run.

```ts
import { test, expect } from "../e2e/fixtures";
import { seedEvent } from "../e2e/convex";
test("production Events navigation", async ({ signIn }, info) => {
	test.setTimeout(150000);
	const admin = await signIn("admin");
	const student = await signIn("student");
	const titles = ["Community Dinner","First Gen Open House","Peer Mentor Workshop","Welcome Breakfast","Faculty Lunch","Graduate Panel","Campus Tour","Coffee Hour","Career Fair","Volunteer Training","Student Showcase","Alumni Reception"];
	for (const [i,title] of titles.entries()) await seedEvent(admin.email,{title, daysFromToday: i+1});
	for (const [role, page] of [["student",student.page],["admin",admin.page]] as const) {
		if (info.project.name==="desktop") await page.setViewportSize({width:1280,height:800});
		const samples=[];
		for (let i=0;i<8;i++) {
			await page.goto("/"+role+"/events",{waitUntil:"commit"});
			await expect(page.getByText("Community Dinner",{exact:true}).filter({visible:true}).first()).toBeVisible();
			await page.waitForTimeout(350);
			const result=await page.evaluate(()=>({
				nodes:document.querySelectorAll("*").length,
				js:performance.getEntriesByType("resource").filter(r=>r.name.includes(".js")).reduce((sum,r)=>sum+(r as PerformanceResourceTiming).decodedBodySize,0),
				ready:performance.now()-350
			}));
			if(i>0)samples.push(result);
		}
		console.log(JSON.stringify({role,device:info.project.name,samples}));
		await page.screenshot({path:"/tmp/perf/"+process.env.STAGE+"-"+role+"-"+info.project.name+".png",scale:"css",animations:"disabled"});
	}
});

```
