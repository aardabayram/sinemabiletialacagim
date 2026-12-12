#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "./createServer";

async function main() {
  await createMcpServer().connect(new StdioServerTransport());
  process.stderr.write("[paribu-cineverse-seats MCP] ready on stdio\n");
}

main().catch((err) => {
  process.stderr.write(`[paribu-cineverse-seats MCP] fatal: ${err}\n`);
  process.exit(1);
});
