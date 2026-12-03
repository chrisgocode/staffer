export type Cell = { text: string; isThreeColumnHeader: boolean };

export type TableRows = Cell[][];

const HTML_COMMENT = /<!--[\s\S]*?-->/g;
const TABLE = /<table\b[\s\S]*?<\/table>/gi;
const ROW_START = /<tr\b[^>]*>/i;
const CELL_UP_TO_NEXT_BOUNDARY =
	/<(?<tag>td|th)\b(?<attrs>[^>]*)>(?<body>[\s\S]*?)(?=<\/t[dh]>|<t[dh]\b|<\/tr>|<\/table>|$)/gi;
const THREE_COLUMN_SPAN = /colspan\s*=\s*["']?3\b/i;
const ENTITY = /&(?<body>#x[0-9a-f]+|#\d+|[a-z]+);/gi;

const NAMED_ENTITIES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
	nbsp: " ",
	ndash: "–",
	mdash: "—",
	rsquo: "’",
	lsquo: "‘",
};

export function renderedContentOf(page: unknown): string {
	if (typeof page === "object" && page !== null && "content" in page) {
		const content = page.content;
		if (
			typeof content === "object" &&
			content !== null &&
			"rendered" in content &&
			typeof content.rendered === "string"
		) {
			return content.rendered;
		}
	}
	throw new Error("BU calendar page has no content.rendered string");
}

export function tablesOf(html: string): TableRows[] {
	const tables = html.replace(HTML_COMMENT, "").match(TABLE) ?? [];
	return tables.map((table) =>
		table
			.split(ROW_START)
			.slice(1)
			.map(cellsOfRow)
			.filter((cells) => cells.length > 0),
	);
}

function cellsOfRow(rowHtml: string): Cell[] {
	return [...rowHtml.matchAll(CELL_UP_TO_NEXT_BOUNDARY)].map((match) => {
		const { tag = "", attrs = "", body = "" } = match.groups ?? {};
		return {
			text: plainText(body),
			isThreeColumnHeader:
				tag.toLowerCase() === "th" && THREE_COLUMN_SPAN.test(attrs),
		};
	});
}

function plainText(html: string): string {
	return decodeEntities(html.replace(/<[^>]*>/g, " "))
		.replace(/\s+/g, " ")
		.trim();
}

function decodeEntities(text: string): string {
	return text.replace(ENTITY, (entity, body: string) =>
		body.startsWith("#")
			? decodeNumericEntity(entity, body)
			: (NAMED_ENTITIES[body.toLowerCase()] ?? entity),
	);
}

function decodeNumericEntity(entity: string, body: string): string {
	const isHex = body[1] === "x" || body[1] === "X";
	const codePoint = isHex
		? Number.parseInt(body.slice(2), 16)
		: Number.parseInt(body.slice(1), 10);
	return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : entity;
}
