import "./env";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { database } from "./db";
import { descriptions, input, lookup, names } from "./tools";
async function start() {
  const db = await database(
    process.env.DATABASE_URL,
    process.env.DATA_DIR || "memory://",
    !!process.env.DATABASE_URL,
  );
  const server = new McpServer({ name: "one-inbox", version: "2.0.0" });
  for (const name of names)
    server.registerTool(
      name,
      {
        description: descriptions[name],
        inputSchema: input.shape,
        annotations: { readOnlyHint: true },
      },
      async (args) => ({
        content: [
          { type: "text", text: JSON.stringify(await lookup(db, name, args)) },
        ],
      }),
    );
  server.server.onclose = () => {
    void db.close();
  };
  await server.connect(new StdioServerTransport());
}
void start();
