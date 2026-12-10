import { AxeBuilder } from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import {
	type BrowserContext,
	expect,
	type Page,
	test as base,
} from "@playwright/test";
import { type AccessGrant, purgeAccount, seedAccessGrant } from "./convex";

const MINIMUM_TARGET_SIZE = 44;
const BLOCKING_IMPACTS = new Set(["serious", "critical"]);

const INTERACTIVE_ELEMENTS = [
	"a[href]",
	"button",
	"input:not([type=hidden])",
	"select",
	"textarea",
	"summary",
	"[role=button]",
	"[role=link]",
	"[role=checkbox]",
	"[role=menuitem]",
	"[role=tab]",
	"[tabindex]:not([tabindex='-1'])",
].join(",");

type FoundViolation = {
	rule: string;
	element: string;
};

type KnownViolation = {
	rule: string;
	element: string;
	reason: string;
};

type KnownViolationWithGeneratedId = {
	rule: string;
	element: RegExp;
	reason: string;
};

const SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL =
	"Under 44px today; the mobile overhaul (#131) resizes it";

const LOW_CONTRAST_UNTIL_THE_MOBILE_OVERHAUL =
	"Fails colour contrast today; the mobile overhaul (#131) restyles it";

const KNOWN_VIOLATIONS: KnownViolation[] = [
	{
		rule: "target-size",
		element: 'button "Sign in with Google"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'a "Schedule"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'a "Events"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'a "Sign Up For Events"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "ES"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "EEM"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "EA"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Toggle theme"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Create new event"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'div "DayWeek"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Day"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Week"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Previous day"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Next day"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Filters"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Edit event"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Delete event"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Back to Dashboard"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'div "Pending1Scheduled"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Pending1"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Scheduled"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "target-size",
		element: 'button "Approve"',
		reason: SMALL_TARGET_UNTIL_THE_MOBILE_OVERHAUL,
	},
	{
		rule: "color-contrast",
		element: '.py-0\\.5 "PENDING"',
		reason: LOW_CONTRAST_UNTIL_THE_MOBILE_OVERHAUL,
	},
];

const KNOWN_VIOLATIONS_WITH_GENERATED_ID: KnownViolationWithGeneratedId[] = [
	{
		rule: "aria-valid-attr-value",
		element: /^#radix-[^ ]+-trigger-day$/,
		reason:
			"The calendar's Day tab points at a panel that is not rendered, and Radix generates a new id on every render; #131 reworks the calendar",
	},
];

async function undersizedTargets(page: Page): Promise<FoundViolation[]> {
	return page.evaluate(
		({ selector, minimum }) =>
			Array.from(document.querySelectorAll(selector)).flatMap((element) => {
				const { width, height } = element.getBoundingClientRect();
				const hidden = width === 0 && height === 0;

				if (hidden || (width >= minimum && height >= minimum)) return [];

				const label =
					element.getAttribute("aria-label") ?? element.textContent.trim();

				return [
					{
						rule: "target-size",
						element: `${element.tagName.toLowerCase()} "${label}"`,
					},
				];
			}),
		{ selector: INTERACTIVE_ELEMENTS, minimum: MINIMUM_TARGET_SIZE },
	);
}

async function axeElement(page: Page, rule: string, target: string[]) {
	const selector = target.join(" ");

	if (rule !== "color-contrast") return selector;

	const text = await page.locator(selector).textContent();

	return `${selector} "${text?.trim()}"`;
}

async function blockingAxeViolations(page: Page): Promise<FoundViolation[]> {
	const { violations } = await new AxeBuilder({ page }).analyze();

	const found = await Promise.all(
		violations
			.filter((violation) => BLOCKING_IMPACTS.has(violation.impact ?? ""))
			.flatMap((violation) =>
				violation.nodes.map(async (node) => ({
					rule: violation.id,
					element: await axeElement(page, violation.id, node.target.map(String)),
				})),
			),
	);

	return found.filter((violation) => !isKnown(violation));
}

function isKnown(found: FoundViolation): boolean {
	return (
		KNOWN_VIOLATIONS.some(
			(known) => known.rule === found.rule && known.element === found.element,
		) ||
		KNOWN_VIOLATIONS_WITH_GENERATED_ID.some(
			(known) =>
				known.rule === found.rule && known.element.test(found.element),
		)
	);
}

async function overflowsHorizontally(page: Page): Promise<boolean> {
	return page.evaluate(
		() =>
			document.documentElement.scrollWidth >
			document.documentElement.clientWidth,
	);
}

function summarize({ rule, element }: FoundViolation): string {
	return `${rule}: ${element}`;
}

export async function expectMobileBasics(page: Page) {
	expect(await overflowsHorizontally(page), "horizontal scroll").toBe(false);

	const violations = [
		...(await blockingAxeViolations(page)),
		...(await undersizedTargets(page)).filter((found) => !isKnown(found)),
	];

	expect(violations.map(summarize), "mobile basics violations").toEqual([]);
}

export type Role = "student" | "eventManager" | "admin";

export type SignedInAccount = {
	role: Role;
	email: string;
	name: string;
	page: Page;
};

const ACCOUNTS = {
	student: {
		slug: "student",
		name: "E2E Student",
		grant: { role: "STUDENT", canManageEvents: false },
		home: "/student",
	},
	eventManager: {
		slug: "event-manager",
		name: "E2E Event Manager",
		grant: { role: "STUDENT", canManageEvents: true },
		home: "/admin",
	},
	admin: {
		slug: "admin",
		name: "E2E Admin",
		grant: { role: "ADMIN", canManageEvents: false },
		home: "/admin",
	},
} as const satisfies Record<
	Role,
	{ slug: string; name: string; grant: AccessGrant; home: string }
>;

async function continueWithGoogleAs(page: Page, email: string, name: string) {
	await page.goto("/");
	await page.getByRole("button", { name: "Sign in with Google" }).click();
	await page.getByLabel("Email").fill(email);
	await page.getByLabel("Name").fill(name);
	await page.getByRole("button", { name: "Continue" }).click();
}

type Fixtures = {
	signIn: (role: Role) => Promise<SignedInAccount>;
};

export const test = base.extend<Fixtures>({
	signIn: async ({ browser }, provide, testInfo) => {
		const emails: string[] = [];
		const contexts: BrowserContext[] = [];

		await provide(async (role) => {
			const { slug, name, grant, home } = ACCOUNTS[role];
			const email = `e2e-${slug}-${randomUUID().slice(0, 8)}@example.com`;

			const {
				baseURL,
				viewport,
				userAgent,
				deviceScaleFactor,
				isMobile,
				hasTouch,
			} = testInfo.project.use;

			emails.push(email);
			await seedAccessGrant(email, grant);

			const context = await browser.newContext({
				baseURL,
				viewport,
				userAgent,
				deviceScaleFactor,
				isMobile,
				hasTouch,
			});

			contexts.push(context);

			const page = await context.newPage();

			await continueWithGoogleAs(page, email, name);
			await expect(page).toHaveURL(home);

			return { role, email, name, page };
		});

		await Promise.all(contexts.map((context) => context.close()));
		await Promise.all(emails.map((email) => purgeAccount(email)));
	},
});

export { expect };
