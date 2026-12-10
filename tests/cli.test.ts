import { execFileSync, spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..");
const bundle = path.join(root, "cli/dist/cli.mjs");
const cliVersion = JSON.parse(readFileSync(path.join(root, "cli/package.json"), "utf8")).version as string;

function runCli(args: string[], env: Record<string, string> = {}) {
  const result = spawnSync(process.execPath, [bundle, ...args], {
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1", ...env },
    timeout: 60_000,
  });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr };
}

interface RpcMessage {
  id?: number;
  result?: Record<string, unknown>;
  error?: { message: string };
}

/** Drives the stdio MCP server: sends newline-delimited JSON-RPC and records every stdout line. */
async function withMcpSession<T>(fn: (rpc: (message: object) => void, waitFor: (id: number) => Promise<RpcMessage>, lines: string[]) => Promise<T>) {
  const child = spawn(process.execPath, [bundle, "mcp"], {
    stdio: ["pipe", "pipe", "pipe"],
    env: { ...process.env, NO_COLOR: "1" },
  });
  const lines: string[] = [];
  const waiters = new Map<number, (msg: RpcMessage) => void>();
  const seen = new Map<number, RpcMessage>();
  let buffer = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    buffer += chunk;
    let newline = buffer.indexOf("\n");
    while (newline >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line) {
        lines.push(line);
        const parsed = JSON.parse(line) as RpcMessage;
        if (typeof parsed.id === "number") {
          seen.set(parsed.id, parsed);
          waiters.get(parsed.id)?.(parsed);
        }
      }
      newline = buffer.indexOf("\n");
    }
  });
  const rpc = (message: object) => {
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  };
  const waitFor = (id: number) =>
    new Promise<RpcMessage>((resolve, reject) => {
      const existing = seen.get(id);
      if (existing) return resolve(existing);
      const timer = setTimeout(() => reject(new Error(`No MCP response for id ${id}`)), 20_000);
      waiters.set(id, (msg) => {
        clearTimeout(timer);
        resolve(msg);
      });
    });
  try {
    return await fn(rpc, waitFor, lines);
  } finally {
    child.stdin.end();
    await new Promise<void>((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", () => resolve());
      setTimeout(() => {
        child.kill("SIGTERM");
      }, 5_000).unref();
    });
  }
}

beforeAll(() => {
  execFileSync(process.execPath, [path.join(root, "cli/build.mjs")], { cwd: root, stdio: "pipe" });
}, 120_000);

describe("post-quantum-ready CLI", () => {
  it("prints help with exit 0", () => {
    const { code, stdout } = runCli(["--help"]);
    expect(code).toBe(0);
    expect(stdout).toContain("Usage");
    expect(stdout).toContain("--min-grade");
    expect(stdout).toContain("mcp");
  });

  it("prints the package version", () => {
    const { code, stdout } = runCli(["--version"]);
    expect(code).toBe(0);
    expect(stdout.trim()).toBe(cliVersion);
    expect(runCli(["-v"]).stdout.trim()).toBe(cliVersion);
  });

  it("exits 2 on a missing domain, unknown flag, or bad gate value", () => {
    for (const args of [[], ["--bogus"], ["--min-grade", "Z", "example.com"], ["--min-score", "101", "example.com"], ["--json", "--markdown", "example.com"]]) {
      const { code, stderr, stdout } = runCli(args);
      expect(code, args.join(" ")).toBe(2);
      expect(stderr).toContain("error:");
      expect(stdout).toBe("");
    }
  });

  it("rejects localhost with a clean error and exit 3", () => {
    const { code, stderr, stdout } = runCli(["localhost"]);
    expect(code).toBe(3);
    expect(stderr).toContain("valid public domain");
    expect(stderr).not.toContain("    at ");
    expect(stdout).toContain("probe failed");
  });

  it("emits a JSON error object for a single unprobeable domain", () => {
    const { code, stdout } = runCli(["--json", "localhost"]);
    expect(code).toBe(3);
    const parsed = JSON.parse(stdout) as { domain: string; error: string };
    expect(parsed.domain).toBe("localhost");
    expect(parsed.error).toContain("valid public domain");
  });

  it("emits no ANSI escapes when NO_COLOR is set", () => {
    const { stdout } = runCli(["localhost"], { FORCE_COLOR: "1" });
    expect(stdout).not.toContain("\u001b[");
  });

  describe.skipIf(!process.env.LIVE)("live probes (LIVE=1)", () => {
    it("scans google.com and returns a full JSON report", () => {
      const { code, stdout } = runCli(["--json", "google.com"]);
      expect(code).toBe(0);
      const report = JSON.parse(stdout) as { domain: string; overallScore: number; grade: string; raw: { keyExchangeGroup: string | null } };
      expect(report.domain).toBe("google.com");
      expect(report.overallScore).toBeGreaterThan(0);
      expect(report.grade).toMatch(/^[A-F][+-]?$/);
      expect(report.raw.keyExchangeGroup).toContain("MLKEM");
    }, 60_000);

    it("fails the CI gate when the score is below --min-score", () => {
      const { code, stderr } = runCli(["--min-score", "100", "google.com"]);
      expect(code).toBe(1);
      expect(stderr).toContain("below --min-score 100");
    }, 60_000);
  });
});

describe("post-quantum-ready mcp (stdio)", () => {
  it("completes the handshake, lists tools, and keeps stdout clean", async () => {
    await withMcpSession(async (rpc, waitFor, lines) => {
      rpc({
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "vitest", version: "0.0.0" } },
      });
      const init = await waitFor(1);
      expect(init.result?.serverInfo).toMatchObject({ name: "io.github.nirholas/post-quantum-ready", version: cliVersion });

      rpc({ method: "notifications/initialized" });
      rpc({ id: 2, method: "tools/list" });
      const list = await waitFor(2);
      const names = (list.result?.tools as { name: string }[]).map((t) => t.name);
      expect(names).toContain("check_domain");
      expect(names).toContain("get_scoring_methodology");

      rpc({ id: 3, method: "tools/call", params: { name: "get_scoring_methodology", arguments: {} } });
      const call = await waitFor(3);
      const content = call.result?.content as { type: string; text: string }[];
      expect(content[0]?.type).toBe("text");
      expect(content[0]?.text).toContain("Scoring Methodology");
      expect(content[0]?.text).toContain("X25519MLKEM768");

      rpc({ id: 4, method: "tools/call", params: { name: "check_domain", arguments: { domain: "localhost" } } });
      const blocked = await waitFor(4);
      expect(blocked.result?.isError).toBe(true);
      expect((blocked.result?.content as { text: string }[])[0]?.text).toContain("valid public domain");

      expect(lines.length).toBeGreaterThanOrEqual(4);
      for (const line of lines) {
        expect(() => JSON.parse(line), `non-JSON on stdout: ${line}`).not.toThrow();
      }
    });
  }, 60_000);

  it("exits when the client closes stdin", async () => {
    const child = spawn(process.execPath, [bundle, "mcp"], { stdio: ["pipe", "pipe", "pipe"] });
    const exited = new Promise<number | null>((resolve) => child.once("exit", (code) => resolve(code)));
    child.stdin.end();
    expect(await exited).toBe(0);
  }, 20_000);
});
