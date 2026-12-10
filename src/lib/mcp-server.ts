import { createMcpHandler } from "mcp-handler";
import { MCP_INSTRUCTIONS, registerPostQuantumTools } from "@/lib/mcp-tools";
import { runPublicScan } from "@/lib/scan-service";
import { MCP_SERVER_NAME, MCP_SERVER_VERSION } from "@/lib/site-content";

export const mcpHandler = createMcpHandler(
  (server) => {
    registerPostQuantumTools(server, { scan: runPublicScan });
  },
  {
    serverInfo: {
      name: MCP_SERVER_NAME,
      version: MCP_SERVER_VERSION,
    },
    instructions: MCP_INSTRUCTIONS,
    telemetry: false,
  }
);
