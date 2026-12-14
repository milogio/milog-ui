import { accountBody, accountError, accountJson, accountSession, createApiKeyServer, getEntitlementServer, listApiKeysServer, requireKeyManager } from "@/lib/accountServer";
import { MiLogServerError } from "@/lib/milogServer";
import { assertSameOrigin } from "@/lib/requestOrigin";

export async function GET() {
  try {
    const session = await accountSession();
    requireKeyManager(session);
    return accountJson({ data: await listApiKeysServer(session) });
  } catch (error) {
    return accountError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const session = await accountSession();
    requireKeyManager(session);
    const body = await accountBody(request);
    if (typeof body.name !== "string" || !body.name.trim() || (body.kind !== "temporary" && body.kind !== "paid") || typeof body.password !== "string" || !body.password) {
      throw new MiLogServerError("A name, temporary or paid key kind, and current password are required.", 422, "validation");
    }
    if (body.kind === "paid" && (await getEntitlementServer(session)).can_create_paid_key !== true) {
      throw new MiLogServerError("Paid key creation is unavailable for this account.", 403, "forbidden", { apiCode: "entitlement_required" });
    }
    const result = await createApiKeyServer({ name: body.name.trim(), kind: body.kind, password: body.password }, session);
    return accountJson(result, 201);
  } catch (error) {
    return accountError(error);
  }
}
