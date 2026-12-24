import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { endpoints, openAccess } from "@/lib/mcp/oauth";
import { INSTRUCTIONS, registerTools } from "@/lib/mcp/tools";

const handler = withMcpAuth(
  createMcpHandler(registerTools, { serverInfo: { name: "dg-creator-analytics", version: "1.0.0" }, instructions: INSTRUCTIONS }),
  (req, token) => {
    const t = openAccess(token);
    if (!token || !t || t.resource !== endpoints(req).resource) return undefined;
    return { token, clientId: t.clientId, scopes: [], expiresAt: t.exp };
  },
  { required: true, resourceMetadataPath: "/.well-known/oauth-protected-resource/api/mcp" },
);

export { handler as GET, handler as POST, handler as DELETE };
