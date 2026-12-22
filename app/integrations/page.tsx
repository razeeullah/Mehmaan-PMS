import { requireSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { INTEGRATION_DIRECTORY } from "@/lib/open-api";
import { IntegrationsClient } from "@/components/integrations-client";

export const dynamic = "force-dynamic";

export default async function IntegrationsPage() {
  const session = await requireSession(["OWNER", "MANAGER"]);
  const [keys, webhooks, deliveries] = await Promise.all([
    repo.apiKeys(session.hotelId),
    repo.webhookSubscriptions(session.hotelId),
    repo.webhookDeliveries(session.hotelId),
  ]);

  return (
    <IntegrationsClient
      initialKeys={keys.map((k) => ({
        id: k.id,
        name: k.name,
        keyPrefix: k.keyPrefix,
        scopes: JSON.parse(k.scopesJson || "[]"),
        ipAllowlist: k.ipAllowlistJson ? JSON.parse(k.ipAllowlistJson) : [],
        rateLimitPerMin: k.rateLimitPerMin,
        revoked: k.revoked === 1,
        lastUsedAt: k.lastUsedAt ?? null,
      }))}
      initialWebhooks={webhooks.map((w) => ({
        id: w.id,
        url: w.url,
        events: JSON.parse(w.eventsJson || "[]"),
        active: w.active === 1,
      }))}
      initialDeliveries={deliveries}
      directory={INTEGRATION_DIRECTORY}
    />
  );
}
