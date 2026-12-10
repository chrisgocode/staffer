import { AxeBuilder } from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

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

type KnownViolation = {
	rule: string;
	element: string;
};

const KNOWN_VIOLATIONS: KnownViolation[] = [
	{ rule: "target-size", element: 'button "Sign in with Google"' },
];

async function undersizedTargets(page: Page): Promise<KnownViolation[]> {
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

async function blockingAxeViolations(page: Page): Promise<KnownViolation[]> {
	const { violations } = await new AxeBuilder({ page }).analyze();

	return violations
		.filter((violation) => BLOCKING_IMPACTS.has(violation.impact ?? ""))
		.flatMap((violation) =>
			violation.nodes.map((node) => ({
				rule: violation.id,
				element: node.target.join(" "),
			})),
		)
		.filter((found) => !isKnown(found));
}

function isKnown(found: KnownViolation): boolean {
	return KNOWN_VIOLATIONS.some(
		(known) => known.rule === found.rule && known.element === found.element,
	);
}

async function overflowsHorizontally(page: Page): Promise<boolean> {
	return page.evaluate(
		() =>
			document.documentElement.scrollWidth >
			document.documentElement.clientWidth,
	);
}

function summarize({ rule, element }: KnownViolation): string {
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

export { expect, test };
