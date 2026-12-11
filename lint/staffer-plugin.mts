import {
	type CreateOnceRule,
	type ESTree,
	eslintCompatPlugin,
} from "@oxlint/plugins";

type Expression = ESTree.Expression | ESTree.SpreadElement;

type FunctionNode = ESTree.Function | ESTree.ArrowFunctionExpression;

const EQUALITY_OPERATORS = new Set(["===", "!==", "==", "!="]);

const STARTS_WITH_QUOTE = /^["']/;

const RULE_NAME = String.raw`[\w@-]+(?:/[\w-]+)*`;

const BARE_LINT_DIRECTIVE = new RegExp(
	String.raw`^\s*(?:oxlint|eslint)-(?:disable|enable)(?:-next-line|-line)?(?:\s+${RULE_NAME}(?:\s*,\s*${RULE_NAME})*)?\s*$`,
);

const BARE_TYPESCRIPT_DIRECTIVE = /^\s*@ts-expect-error\s*$/;

const noComments: CreateOnceRule = {
	meta: {
		type: "suggestion",
		docs: {
			description:
				"Disallow comments: code must explain itself through names and structure. Bare lint directives and `@ts-expect-error` are allowed.",
		},
		schema: [],
		messages: {
			comment:
				"Remove this comment. Make the code say it instead: rename, extract a well-named function or constant, or simplify.",
		},
	},
	createOnce(context) {
		return {
			Program() {
				for (const comment of context.sourceCode.getAllComments()) {
					if (isBareToolDirective(comment.value)) continue;
					context.report({ loc: comment.loc, messageId: "comment" });
				}
			},
		};
	},
};

function isBareToolDirective(commentText: string): boolean {
	return (
		BARE_LINT_DIRECTIVE.test(commentText) ||
		BARE_TYPESCRIPT_DIRECTIVE.test(commentText)
	);
}

const noTrivialFunction: CreateOnceRule = {
	meta: {
		type: "suggestion",
		docs: {
			description:
				"Disallow named functions that only wrap a typeof / null / instanceof shape check",
		},
		schema: [],
		messages: {
			trivial:
				"`{{name}}` only wraps a shape check on its parameters. Inline the check where it's used instead of naming it.",
		},
	},
	createOnce(context) {
		function check(fn: FunctionNode, name: string): void {
			const returned = returnedExpression(fn);

			if (returned === null) return;

			const params = new Set(
				fn.params.flatMap((param) =>
					param.type === "Identifier" ? [param.name] : [],
				),
			);

			if (params.size === 0 || !isTypeCheck(returned, params)) return;
			context.report({ node: fn, messageId: "trivial", data: { name } });
		}

		return {
			FunctionDeclaration(node) {
				if (node.id !== null) check(node, node.id.name);
			},
			VariableDeclarator(node) {
				const { id, init } = node;

				if (id.type !== "Identifier" || init === null) return;

				if (
					init.type === "ArrowFunctionExpression" ||
					init.type === "FunctionExpression"
				) {
					check(init, id.name);
				}
			},
		};
	},
};

function returnedExpression(fn: FunctionNode): Expression | null {
	const { body } = fn;

	if (body === null) return null;

	if (body.type !== "BlockStatement") return body;
	const [statement, ...rest] = body.body;

	if (rest.length > 0 || statement?.type !== "ReturnStatement") return null;

	return statement.argument;
}

function isTypeCheck(node: Expression, params: Set<string>): boolean {
	if (node.type === "ParenthesizedExpression") {
		return isTypeCheck(node.expression, params);
	}

	if (node.type === "LogicalExpression") {
		return (
			node.operator !== "??" &&
			isTypeCheck(node.left, params) &&
			isTypeCheck(node.right, params)
		);
	}

	if (node.type === "UnaryExpression") {
		return (
			node.operator === "!" &&
			(isParam(node.argument, params) || isTypeCheck(node.argument, params))
		);
	}

	if (node.type === "BinaryExpression") return isTypeComparison(node, params);

	if (node.type === "CallExpression") {
		return isArrayIsArrayOfParam(node, params);
	}

	return false;
}

function isTypeComparison(
	{
		operator,
		left,
		right,
	}: ESTree.BinaryExpression | ESTree.PrivateInExpression,
	params: Set<string>,
): boolean {
	if (operator === "instanceof") return isParam(left, params);

	if (operator === "in") return isStringLiteral(left) && isParam(right, params);

	if (!EQUALITY_OPERATORS.has(operator)) return false;

	return (
		(isTypeofParam(left, params) && isStringLiteral(right)) ||
		(isTypeofParam(right, params) && isStringLiteral(left)) ||
		(isParam(left, params) && isNullish(right)) ||
		(isParam(right, params) && isNullish(left))
	);
}

function isArrayIsArrayOfParam(
	{ callee, arguments: args }: ESTree.CallExpression,
	params: Set<string>,
): boolean {
	const [onlyArgument, ...otherArguments] = args;

	return (
		callee.type === "MemberExpression" &&
		!callee.computed &&
		callee.object.type === "Identifier" &&
		callee.object.name === "Array" &&
		callee.property.type === "Identifier" &&
		callee.property.name === "isArray" &&
		onlyArgument !== undefined &&
		otherArguments.length === 0 &&
		isParam(onlyArgument, params)
	);
}

function isTypeofParam(node: Expression, params: Set<string>): boolean {
	return (
		node.type === "UnaryExpression" &&
		node.operator === "typeof" &&
		isParam(node.argument, params)
	);
}

function isParam(
	node: Expression | ESTree.PrivateIdentifier,
	params: Set<string>,
): boolean {
	return node.type === "Identifier" && params.has(node.name);
}

function isStringLiteral(node: Expression | ESTree.PrivateIdentifier): boolean {
	return node.type === "Literal" && STARTS_WITH_QUOTE.test(node.raw ?? "");
}

function isNullish(node: Expression): boolean {
	return (
		(node.type === "Literal" && node.value === null) ||
		(node.type === "Identifier" && node.name === "undefined")
	);
}

const COLOUR_UTILITY =
	/^(?:bg|text|border(?:-[trblxyse])?|ring|ring-offset|fill|stroke|from|to|via|outline|divide|decoration|caret|shadow|accent|placeholder)-/;

const PALETTE_COLOUR =
	/^(?:black|white|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})(?:\/\d+)?$/;

const ARBITRARY_COLOUR = /^\[(?:#|rgba?\(|hsla?\(|oklch\(|oklab\()/;

const HEX_COLOUR =
	/^#(?:(?=[0-9a-fA-F]*[a-fA-F])[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const CLASS_SEPARATORS = /[\s"'`]+/;

const TRAILING_PUNCTUATION = /[),.;]+$/;

const FUNCTION_COLOUR = /^(?:rgba?|hsla?|oklch|oklab)\(/;

const RADIUS_SIDES = new Set([
	"t",
	"r",
	"b",
	"l",
	"tl",
	"tr",
	"bl",
	"br",
	"s",
	"e",
	"ss",
	"se",
	"es",
	"ee",
]);

const RADIUS_TOKENS = new Set(["sm", "md", "lg", "xl", "full", "none"]);

const noLiteralStyle: CreateOnceRule = {
	meta: {
		type: "suggestion",
		docs: {
			description:
				"Disallow literal colours and radii in strings: use the colour roles and radius tokens from globals.css",
		},
		schema: [],
		messages: {
			literal:
				"`{{value}}` is a literal colour or radius. Use a colour role (bg-surface, text-ok, bg-staff-1) or a radius token (rounded-md, rounded-full) from globals.css.",
		},
	},
	createOnce(context) {
		function check(node: ESTree.Node, text: string): void {
			const tokens = text.split(CLASS_SEPARATORS);

			if (tokens.length === 1 && tokens[0] === "rounded") return;

			for (const value of tokens) {
				if (isLiteralStyle(value)) {
					context.report({ node, messageId: "literal", data: { value } });

					return;
				}
			}
		}

		return {
			Literal(node) {
				if (STARTS_WITH_QUOTE.test(node.raw ?? "")) check(node, String(node.value));
			},
			TemplateElement(node) {
				check(node, node.value.cooked ?? node.value.raw);
			},
		};
	},
};

function isLiteralStyle(token: string): boolean {
	if (HEX_COLOUR.test(token) || FUNCTION_COLOUR.test(token)) return true;

	const utility = token
		.slice(token.lastIndexOf(":") + 1)
		.replace(/^!/, "")
		.replace(TRAILING_PUNCTUATION, "");

	return isLiteralColourUtility(utility) || isLiteralRadiusUtility(utility);
}

function isLiteralColourUtility(utility: string): boolean {
	const prefix = COLOUR_UTILITY.exec(utility);

	if (prefix === null) return false;
	const value = utility.slice(prefix[0].length);

	return PALETTE_COLOUR.test(value) || ARBITRARY_COLOUR.test(value);
}

function isLiteralRadiusUtility(utility: string): boolean {
	const [head, ...rest] = utility.split("-");

	if (head !== "rounded") return false;

	if (rest.length > 0 && RADIUS_SIDES.has(rest[0] ?? "")) rest.shift();

	return rest.length !== 1 || !RADIUS_TOKENS.has(rest[0] ?? "");
}

export default eslintCompatPlugin({
	meta: { name: "staffer" },
	rules: {
		"no-comments": noComments,
		"no-trivial-function": noTrivialFunction,
		"no-literal-style": noLiteralStyle,
	},
});
