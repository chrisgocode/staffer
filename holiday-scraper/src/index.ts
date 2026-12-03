/**
 * nc-staffer-holiday-scraper: a Cron Worker (see wrangler.jsonc) that reads
 * BU's academic calendar and uploads holidays and semesters to Convex.
 *
 * The parser and pre-upload checks live in ./calendar. The scheduled handler
 * that fetches, uploads and reports failures comes next; until then this
 * Worker does nothing. It never has a fetch handler.
 */

export type Env = {
	/** Production Convex HTTP actions origin (`*.convex.site`). A Wrangler var. */
	CONVEX_URL: string;
	/** Bearer key for /calendar/upload*. A Worker secret. */
	CONVEX_API_KEY: string;
	/** Fine-grained token with Issues write on chrisgocode/staffer. A Worker secret. */
	GITHUB_TOKEN: string;
};

export default {} satisfies ExportedHandler<Env>;
