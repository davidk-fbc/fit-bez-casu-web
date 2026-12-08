import type { BrevoClient, BrevoDelivery } from "./brevo";
import type { FulfillmentOutcome } from "./diagnostics";
import { LEAD_MAGNET_TAG, type SystemeClient } from "./systeme";
import type { LeadMagnetSubmission } from "./validation";

export type LeadMagnetLogger = (event: string, context: { code: string; magnetId: string }) => void;

export async function orchestrateLeadMagnet(
  submission: LeadMagnetSubmission,
  templateId: BrevoDelivery["templateId"],
  brevo: BrevoClient,
  systeme: SystemeClient | null,
  log: LeadMagnetLogger = (event, context) => console.error(event, context),
): Promise<FulfillmentOutcome> {
  await brevo.upsertContact(submission.name, submission.email);
  await brevo.sendLeadMagnet({
    name: submission.name,
    email: submission.email,
    templateId,
  });

  // `marketingCode` je tu kvůli diagnostice: bez něj by se v záznamu
  // nedalo odlišit chybějící klíč od odmítnutého požadavku. Doručení
  // kuchařky na něm nestojí - ta už v tuhle chvíli odešla.
  if (!systeme) {
    const code = "systeme_api_key_missing";
    log("lead_magnet_systeme_sync_failed", { code, magnetId: submission.magnetId });
    return { delivered: true, marketingSynced: false, marketingCode: code };
  }

  try {
    await systeme.upsertAndTag(submission.name, submission.email, LEAD_MAGNET_TAG);
    return { delivered: true, marketingSynced: true, marketingCode: null };
  } catch (error) {
    const code = error instanceof Error ? error.message : "unknown";
    log("lead_magnet_systeme_sync_failed", { code, magnetId: submission.magnetId });
    return { delivered: true, marketingSynced: false, marketingCode: code };
  }
}
