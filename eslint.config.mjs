import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
	{
		ignores: [
			".next/**",
			"convex/_generated/**",
			"next-env.d.ts",
			"parser/.venv/**",
		],
	},
	...nextVitals,
	...nextTs,
	{
		rules: {
			// New in eslint-config-next 16. Existing effects set state on purpose;
			// warn until they're reworked rather than block lint.
			"react-hooks/set-state-in-effect": "warn",
		},
	},
];

export default eslintConfig;
