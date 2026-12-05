import { defineCloudflareConfig } from "@opennextjs/cloudflare";

/** No cache overrides: the app has no ISR, so it needs no R2, KV or D1. */
export default defineCloudflareConfig();
