import { createLogger } from "./logger.js";

const log = createLogger("yuno-sms");

const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_FROM_NUMBER = process.env.TWILIO_FROM_NUMBER;

let twilioClient: any = null;

if (TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN) {
  try {
    // Dynamic import so twilio is optional
    const twilio = (await import("twilio")).default;
    twilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
    log.info("SMS provider configured (Twilio)");
  } catch (err) {
    log.warn("Twilio package not installed — SMS will fall back to dev logging", {
      error: String(err),
    });
  }
} else {
  log.warn("SMS credentials not configured — SMS will log to stdout instead of sent");
}

/**
 * Send an SMS message.
 *
 * Falls back to logging if Twilio credentials are not configured.
 * Returns true if the SMS was sent (or logged in dev mode), false on hard failure.
 */
export async function sendSms(phone: string, message: string): Promise<boolean> {
  if (twilioClient && TWILIO_FROM_NUMBER) {
    try {
      await twilioClient.messages.create({
        body: message,
        from: TWILIO_FROM_NUMBER,
        to: phone,
      });
      log.info("SMS sent", { phone: phone });
      return true;
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : String(err);
      log.error("Failed to send SMS", { phone: phone, error: errMessage });
      if (process.env.NODE_ENV === "production") {
        return false;
      }
      // Fall through to dev logging outside production so local testing isn't blocked.
    }
  }

  if (process.env.NODE_ENV === "production") {
    log.error("SMS credentials not configured in production — message dropped", { phone });
    return false;
  }

  // Dev fallback: log the message so it can be copied/tested without credentials.
  log.info("SMS (dev mode — not configured)", { phone: phone, message: message });
  return true;
}

export { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER };
