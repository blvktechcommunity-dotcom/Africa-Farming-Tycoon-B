import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// No incremental/tag cache: every route is prerendered at build time and all
// game state lives in localStorage, so there is no ISR or revalidation to wire
// up — no R2 bucket or KV namespace is needed.
const cloudflareConfig = defineCloudflareConfig({});

const openNextConfig = {
  ...cloudflareConfig,
  // `npm run build` is the OpenNext build itself (Cloudflare Workers Builds runs
  // it), so the adapter must shell out to the plain Next build instead of
  // calling `npm run build` again and recursing into itself.
  buildCommand: "npm run build:next",
};

export default openNextConfig;
