import { endpoints } from "@/lib/mcp/oauth";

export async function GET(req: Request) {
  const { issuer, resource } = endpoints(req);
  return Response.json({ resource, authorization_servers: [issuer], bearer_methods_supported: ["header"], resource_name: "DG Creator Analytics" });
}
