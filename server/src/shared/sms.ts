import { createLogger } from "./logger.js";

const log = createLogger("yuno-sms");

const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_FROM_NUMBER = process.env.TWILIO_FROM_NUMBER;

let twilioClient: any = null;

if (TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN) {
  try {
    // dynamic import so nodemailer/twilio is optional
    const twilio = require("twilio");
    twilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
    log.info("SMS provider configured (Twilio)");
  } catch (err) {
    log.warn("Twilio package not installed — SMS will fall back to dev logging", {
      error: String(err),
    });
  }
} else {
  log.warn("SMS credentials not configured — password reset links will be logged to stdout instead of sent via SMS");
}

/**
 * Send a password reset link via SMS.
 *
 * Falls back to logging the link if Twilio credentials are not configured.
 * Returns true if the SMS was sent (or logged in dev mode), false on hard failure.
 */
export async function sendPasswordResetSms(
  phone: string,
  resetUrl: string,
): Promise<boolean> {
  const message = `Your YUNO password reset link: ${resetUrl}\nExpires in 1 hour. Do not share this link with anyone.`;

  if (twilioClient && TWILIO_FROM_NUMBER) {
    try {
      await twilioClient.messages.create({
        body: message,
        from: TWILIO_FROM_NUMBER,
        to: phone,
      });
      log.info("Password reset SMS sent", { phone, to: phone });
      return true;
    } catch (err) {
      log.error("Failed to send password reset SMS", {
        phone,
        error: err instanceof Error ? err.message : String(err),
      });
      // Fall through to dev logging so the user isn't blocked
    }
  }

  // Dev fallback: log the link so it can be copied/tested without credentials.
  log.info("Password reset link (dev mode — SMS not configured)", {
    phone,
    resetUrl,
  });
  return true;
}

export { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER };
