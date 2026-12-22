import {
  clientIp,
  consumeRateLimit,
  rateLimitResponse,
} from "@/lib/http/rate-limit";
import { cachedOptimize } from "@/lib/optimizer/cache";
import { hydrateBuild } from "@/lib/optimizer/hydrate";
import { snapshotUsesBlockedReceiver } from "@/lib/optimizer/optic-rail";
import { optimizeWeapon } from "@/lib/optimizer/optimize";
import { parseOptimizeRequest } from "@/lib/optimizer/request";
import { OptimizerError } from "@/lib/optimizer/types";
import { getCatalog } from "@/lib/tarkov/catalog";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request) {
  const limited = consumeRateLimit(
    `optimize:${clientIp(request)}`,
    12,
    60_000,
  );
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  let parsed;
  try {
    parsed = parseOptimizeRequest(rawBody);
  } catch (error) {
    if (error instanceof OptimizerError) {
      return Response.json({ error: error.code }, { status: error.status });
    }
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }

  let catalog;
  try {
    catalog = await getCatalog(parsed.lang);
  } catch {
    return Response.json({ error: "catalog_unavailable" }, { status: 502 });
  }

  try {
    let snapshot = parsed.snapshot;
    if (
      snapshot &&
      snapshotUsesBlockedReceiver(
        catalog,
        parsed.weaponId,
        snapshot,
        parsed.constraints,
      )
    ) {
      snapshot = null;
    }

    const result = snapshot
      ? hydrateBuild(catalog, parsed.weaponId, snapshot, parsed.constraints)
      : cachedOptimize(
          catalog.fetchedAt,
          parsed.weaponId,
          parsed.constraints,
          () => optimizeWeapon(catalog, parsed.weaponId, parsed.constraints),
          parsed.lang,
        );
    return Response.json(result);
  } catch (error) {
    if (error instanceof OptimizerError) {
      return Response.json({ error: error.code }, { status: error.status });
    }
    return Response.json({ error: "optimize_failed" }, { status: 500 });
  }
}
