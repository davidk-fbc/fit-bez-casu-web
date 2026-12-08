import { after } from "next/server";
import {
  createDeliveryRecorder,
  readDiagnosticsConfig,
  type DeliveryRecorder,
} from "@/lib/lead-magnets/diagnostics";
import { fulfillLeadMagnet } from "@/lib/lead-magnets/fulfillment";
import { handleLeadMagnetSubscribe } from "@/lib/lead-magnets/handler";
import { MemoryRateLimiter } from "@/lib/lead-magnets/rate-limit";

export const runtime = "nodejs";

const limiter = new MemoryRateLimiter();

let recorder: DeliveryRecorder | null | undefined;

/** Čte se až za běhu, ne při sestavení, a jen jednou za instanci. */
function deliveryRecorder(): DeliveryRecorder | null {
  if (recorder === undefined) {
    const config = readDiagnosticsConfig(process.env);
    recorder = config ? createDeliveryRecorder(config) : null;
  }
  return recorder;
}

export async function POST(request: Request) {
  const record = deliveryRecorder();
  return handleLeadMagnetSubscribe(request, {
    fulfill: fulfillLeadMagnet,
    limiter,
    // `after` pustí zápis až po odeslání odpovědi, takže kupující na
    // diagnostiku nečeká ani o milisekundu.
    record: record ? (entry) => after(() => record(entry)) : undefined,
  });
}
