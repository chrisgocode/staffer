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

export default eslintCompatPlugin({
	meta: { name: "staffer" },
	rules: {
		"no-comments": noComments,
		"no-trivial-function": noTrivialFunction,
	},
});
