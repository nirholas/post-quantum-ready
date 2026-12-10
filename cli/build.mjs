import { chmodSync, copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const pkg = JSON.parse(readFileSync(resolve(here, "package.json"), "utf8"));
const outfile = resolve(here, "dist/cli.mjs");

rmSync(resolve(here, "dist"), { recursive: true, force: true });
mkdirSync(resolve(here, "dist"), { recursive: true });

const result = await build({
  entryPoints: [resolve(here, "src/cli.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  minify: false,
  legalComments: "linked",
  metafile: true,
  logLevel: "warning",
  alias: { "@": resolve(root, "src") },
  tsconfig: resolve(root, "tsconfig.json"),
  define: {
    __CLI_VERSION__: JSON.stringify(pkg.version),
    "process.env.NEXT_PUBLIC_SITE_URL": "undefined",
  },
  banner: {
    js: [
      "#!/usr/bin/env node",
      "import { createRequire as __pqrCreateRequire } from 'node:module';",
      "const require = __pqrCreateRequire(import.meta.url);",
    ].join("\n"),
  },
});

const forbidden = /(^|\/)node_modules\/(next|react|react-dom|mcp-handler)\/|(^|\/)next\/server/;
const offenders = Object.keys(result.metafile.inputs).filter((input) => forbidden.test(input));
if (offenders.length > 0) {
  rmSync(outfile, { force: true });
  console.error("Build failed: the CLI bundle pulled in web-app-only modules:");
  for (const offender of offenders) console.error(`  ${offender}`);
  console.error("Fix the import path in cli/src or src/lib so the CLI never reaches them.");
  process.exit(1);
}

const outputKey = Object.keys(result.metafile.outputs).find((key) => key.endsWith("cli.mjs"));
const external = result.metafile.outputs[outputKey].imports.filter(
  (i) => i.external && !i.path.startsWith("node:") && !builtinModules.includes(i.path)
);
if (external.length > 0) {
  rmSync(outfile, { force: true });
  console.error("Build failed: the bundle has non-builtin runtime imports:");
  for (const i of external) console.error(`  ${i.path}`);
  process.exit(1);
}

copyFileSync(resolve(root, "LICENSE"), resolve(here, "LICENSE"));
chmodSync(outfile, 0o755);
const bytes = readFileSync(outfile).length;
console.log(`Built ${pkg.name}@${pkg.version}: cli/dist/cli.mjs (${(bytes / 1024).toFixed(0)} KiB)`);
