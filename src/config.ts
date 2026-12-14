import "dotenv/config";

function str(name: string, fallback = ""): string {
  return process.env[name]?.trim() || fallback;
}
function num(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}
function bool(name: string, fallback: boolean): boolean {
  const v = process.env[name]?.trim().toLowerCase();
  if (v === "true") return true;
  if (v === "false") return false;
  return fallback;
}

export const config = {
  port: num("PORT", 8080),
  publicBaseUrl: str("PUBLIC_BASE_URL", "http://localhost:8080").replace(/\/$/, ""),

  claude: {
    model: str("LLM_MODEL", "claude-opus-5-5"),
    effort: (["low", "medium", "high"].includes(str("LLM_EFFORT")) ? str("LLM_EFFORT") : "low") as "low" | "medium" | "high",
    fastMode: bool("LLM_FAST_MODE", false),
  },

  twilio: {
    accountSid: str("TWILIO_ACCOUNT_SID"),
    authToken: str("TWILIO_AUTH_TOKEN"),
    phoneNumber: str("TWILIO_PHONE_NUMBER"),
    apiKeySid: str("TWILIO_API_KEY_SID"),
    apiKeySecret: str("TWILIO_API_KEY_SECRET"),
    twimlAppSid: str("TWILIO_TWIML_APP_SID"),
    validateSignature: bool("TWILIO_VALIDATE_SIGNATURE", true),
  },

  limits: {
    maxCallSeconds: num("MAX_CALL_SECONDS", 720),
    maxCallsPerCallerPerDay: num("MAX_CALLS_PER_CALLER_PER_DAY", 8),
    maxConcurrentCalls: num("MAX_CONCURRENT_CALLS", 10),
  },

  callerHashSalt: str("CALLER_HASH_SALT", "cold-case-hotline"),
  dataDir: str("DATA_DIR", "data"),
};

/** wss:// URL Twilio connects to for Conversation Relay. */
export function relayWsUrl(): string {
  return config.publicBaseUrl.replace(/^http/, "ws") + "/relay";
}
