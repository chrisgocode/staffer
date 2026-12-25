import { createServer, type IncomingMessage } from "node:http";
import {
	Events,
	type MutableRedirectUri,
	type MutableToken,
	OAuth2Issuer,
	OAuth2Service,
	type TokenRequestIncomingMessage,
} from "oauth2-mock-server";
import { googleIssuer } from "./config";

const issuerUrl = new URL(googleIssuer);
const issuer = new OAuth2Issuer();

issuer.url = issuerUrl.origin;

await issuer.keys.generate("RS256");

const service = new OAuth2Service(issuer);

const identities = new Map<string, { email: string; name: string }>();

service.on(Events.BeforeAuthorizeRedirect, (redirect: MutableRedirectUri, request: IncomingMessage) => {
	const chosen = new URL(request.url ?? "/", issuerUrl).searchParams;
	const code = redirect.url.searchParams.get("code");
	const email = chosen.get("email");

	if (code === null || email === null) return;

	identities.set(code, { email, name: chosen.get("name") ?? email });
});

service.on(Events.BeforeTokenSigning, (token: MutableToken, request: TokenRequestIncomingMessage) => {
	const { code } = request.body;
	const identity = identities.get(code ?? "");

	if (!identity) throw new Error("Unknown authorization code");

	Object.assign(token.payload, {
		sub: `e2e-${identity.email}`,
		email: identity.email,
		email_verified: true,
		name: identity.name,
	});
});

function escapeAttribute(value: string) {
	return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function accountPicker(authorizeRequest: URL) {
	const carriedOver = [...authorizeRequest.searchParams]
		.map(
			([name, value]) =>
				`<input type="hidden" name="${escapeAttribute(name)}" value="${escapeAttribute(value)}">`,
		)
		.join("");

	return `<!doctype html>
<html lang="en">
<head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Mock Google</title></head>
<body>
<main>
<h1>Choose an account</h1>
<form action="/authorize">${carriedOver}
<label>Email <input name="email" type="email" required></label>
<label>Name <input name="name" required></label>
<button>Continue</button>
</form>
</main>
</body>
</html>`;
}

createServer((request, response) => {
	response.setHeader("connection", "close");

	const url = new URL(request.url ?? "/", issuerUrl);

	const needsAccountChoice =
		url.pathname === "/authorize" && !url.searchParams.has("email");

	if (!needsAccountChoice) {
		service.requestHandler(request, response);

		return;
	}

	response.writeHead(200, { "content-type": "text/html" });
	response.end(accountPicker(url));
}).listen(Number(issuerUrl.port), issuerUrl.hostname, () => {
	console.info(`Mock Google issuer at ${issuerUrl.origin}`);
});
