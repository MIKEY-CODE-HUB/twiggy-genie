import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { getMenu, searchRestaurants } from "./catalogue.js";
import {
  menuInput,
  menuOutput,
  searchInput,
  searchOutput,
} from "./catalogue-schemas.js";
import { ServiceError } from "./errors.js";

function buildServer(profile) {
  const server = new McpServer({ name: "twiggy-genie", version: "1.0.0" });

  function register(name, description, inputSchema, outputSchema, service) {
    server.registerTool(
      name,
      {
        description,
        inputSchema,
        outputSchema,
        annotations: { readOnlyHint: true, openWorldHint: false },
      },
      async (args) => {
        try {
          const structuredContent = await service(profile, args);
          return {
            structuredContent,
            content: [
              { type: "text", text: JSON.stringify(structuredContent) },
            ],
          };
        } catch (error) {
          const known = error instanceof ServiceError;
          if (!known) console.error("Catalogue failure", name, error.name);
          return {
            isError: true,
            content: [
              {
                type: "text",
                text: known ? error.message : "Catalogue unavailable",
              },
            ],
          };
        }
      },
    );
  }

  register(
    "search_restaurants",
    "Search open restaurants by default. Each matching_dish meets all dish filters. Recommend only eligible dishes. Allergen labels are declarations, not safety guarantees.",
    searchInput,
    searchOutput,
    searchRestaurants,
  );
  register(
    "get_menu",
    "Read a source restaurant ID. Returns the full menu with eligibility and reasons unless eligible_only is true. Recommend only eligible dishes. Allergen declarations cannot rule out cross-contact.",
    menuInput,
    menuOutput,
    getMenu,
  );
  return server;
}

// A fresh stateless transport and authenticated profile for every POST.
export async function handleMcp(req, res) {
  const server = buildServer(req.user.profile);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.once("close", () =>
    server.close().catch(() => console.error("MCP close failed")),
  );
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
