process.env.TZ = "UTC";

// Convex Auth reads its providers when convex/auth.ts first loads, so the demo
// sign-in provider is only there if this is set by then. Every demo-account
// gate also reads the variable per call, and the tests unset it to check them.
process.env.PREVIEW_DEMO_ACCOUNTS = "true";
