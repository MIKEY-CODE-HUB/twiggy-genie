import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { getMenu, searchRestaurants } from "./catalogue.js";
import {
  menuInput,
  menuOutput,
  searchInput,
  searchOutput,
} from "./catalogue-schemas.js";
import {
  editInput,
  empty,
  cartOutput,
  previewOutput,
  placeInput,
  orderInput,
  orderOutput,
} from "./commerce-schemas.js";
import { editCart, viewCart } from "./cart.js";
import { previewOrder, placeOrder } from "./checkout.js";
import { trackOrder, cancelOrder } from "./orders.js";
import { ServiceError } from "./errors.js";

const read = { readOnlyHint: true, openWorldHint: false };
const mutation = {
  readOnlyHint: false,
  openWorldHint: false,
  destructiveHint: true,
  idempotentHint: false,
};

function buildServer(user) {
  const server = new McpServer({ name: "twiggy-genie", version: "2.0.0" });
  function register(
    name,
    description,
    inputSchema,
    outputSchema,
    annotations,
    run,
  ) {
    server.registerTool(
      name,
      { description, inputSchema, outputSchema, annotations },
      async (args) => {
        try {
          const structuredContent = await run(args);
          return {
            structuredContent,
            content: [
              { type: "text", text: JSON.stringify(structuredContent) },
            ],
          };
        } catch (error) {
          const known = error instanceof ServiceError;
          if (!known) console.error("Tool failed", name, error.name);
          const code = known ? error.code : "INTERNAL_ERROR";
          const message = known ? error.message : "Request failed";
          return {
            isError: true,
            _meta: { code },
            content: [
              { type: "text", text: JSON.stringify({ code, message }) },
            ],
          };
        }
      },
    );
  }

  register(
    "search_restaurants",
    "Search open restaurants by default. Each matching_dish meets the dish filters. Recommend only eligible dishes. Allergen declarations cannot rule out cross-contact.",
    searchInput,
    searchOutput,
    read,
    (args) => searchRestaurants(user.profile, args),
  );
  register(
    "get_menu",
    "Read a source restaurant ID. Returns the full menu with reasons unless eligible_only is true. Recommend only eligible dishes. Allergen declarations cannot rule out cross-contact.",
    menuInput,
    menuOutput,
    read,
    (args) => getMenu(user.profile, args),
  );
  register(
    "add_to_cart",
    "Edit your single-restaurant cart. Default add increments by quantity or 1. Set, remove or swap a line, explicitly clear the cart, or patch constraints. Never clear or relax limits without permission.",
    editInput,
    cartOutput,
    mutation,
    (args) => editCart(user.id, args),
  );
  register(
    "view_cart",
    "Read current quantities, prices in paise, total, ETA, effective restrictions and violations.",
    empty,
    cartOutput,
    read,
    () => viewCart(user.id),
  );
  register(
    "preview_order",
    "Validate the cart and create an expiring quote. Show the items, delivery, total and any extra approval requirement to the user before placing.",
    empty,
    previewOutput,
    { ...mutation, destructiveHint: false },
    () => previewOrder(user.id),
  );
  register(
    "place_order",
    "Place the exact preview only after user confirmation. Above ₹2,000 obtain additional explicit approval. Never silently re-preview or retry.",
    placeInput,
    orderOutput,
    mutation,
    (args) => placeOrder(user.id, args),
  );
  register(
    "track_order",
    "Read your order snapshot, status and recorded events.",
    orderInput,
    orderOutput,
    read,
    (args) => trackOrder(user.id, args),
  );
  register(
    "cancel_order",
    "Cancel your PLACED or ACCEPTED order on explicit request. Cancellation is terminal.",
    orderInput,
    orderOutput,
    { ...mutation, idempotentHint: true },
    (args) => cancelOrder(user.id, args),
  );
  return server;
}

export async function handleMcp(req, res) {
  const server = buildServer(req.user);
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
