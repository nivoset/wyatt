import { developmentOAuthAuthorize } from "@/server/dev-oauth-provider";

export async function GET(request: Request): Promise<Response> {
  return developmentOAuthAuthorize(request);
}
