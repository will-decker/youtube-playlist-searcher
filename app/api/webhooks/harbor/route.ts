import { errorResponse } from "@/server/errors";
import { createHarborWebhookHandler } from "@/server/harbor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const handleWebhook = createHarborWebhookHandler();

export async function POST(request: Request): Promise<Response> {
  try {
    return await handleWebhook(request);
  } catch (error) {
    return errorResponse(error);
  }
}
