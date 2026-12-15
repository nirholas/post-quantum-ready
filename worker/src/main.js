// Worker entry for wrangler: the edge proxy plus the container Durable Object class.
// Tests import index.js directly, which has no Workers-only imports.
export { default } from "./index.js";
export { Scanner } from "./scanner.js";
