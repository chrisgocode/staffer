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

const INSTANT_ANIMATIONS = `*, ::before, ::after {
	animation-duration: 0s !important;
	animation-delay: 0s !important;
	transition-duration: 0s !important;
	transition-delay: 0s !important;
}`;

const KNOWN_VIOLATIONS: KnownViolation[] = [];

const KNOWN_VIOLATIONS_WITH_GENERATED_ID: KnownViolationWithGeneratedId[] = [
	{
		rule: "target-size",
		element: /^button ".+from \d{1,2}:\d{2} [AP]M to \d{1,2}:\d{2} [AP]M, \d+\/\d+ spots filled/,
		reason:
			"Events in the admin Today week calendar are shorter than 44px; #179 replaces that calendar with the approvals queue",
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
	await page.evaluate(() =>
		Promise.allSettled(
			document
				.getAnimations()
				.filter(
					(animation) =>
						animation.effect?.getComputedTiming().endTime !== Infinity,
				)
				.map((animation) => animation.finished),
		),
	);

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
		home: "/student",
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
	signIn: async (
		{
			browser,
			baseURL,
			viewport,
			userAgent,
			deviceScaleFactor,
			isMobile,
			hasTouch,
		},
		provide,
	) => {
		const emails: string[] = [];
		const contexts: BrowserContext[] = [];

		await provide(async (role) => {
			const { slug, grant, home } = ACCOUNTS[role];
			const suffix = randomUUID().slice(0, 8);
			const email = `e2e-${slug}-${suffix}@example.com`;
			const name = `${ACCOUNTS[role].name} ${suffix}`;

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
			await context.addInitScript((css) => {
				const sheet = new CSSStyleSheet();

				sheet.replaceSync(css);
				document.adoptedStyleSheets = [sheet];
			}, INSTANT_ANIMATIONS);

			const page = await context.newPage();

			await continueWithGoogleAs(page, email, name);
			await expect(page).toHaveURL(home);
			await page.getByRole("button", { name: "Got it", exact: true }).click();

			return { role, email, name, page };
		});

		await Promise.all(contexts.map((context) => context.close()));
		await Promise.all(emails.map((email) => purgeAccount(email)));
	},
});

export { expect };
