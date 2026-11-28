import pino from "pino";
import { logLevelSchema, nodeEnvSchema, type Env } from "./env";

type LogLevel = "debug" | "info" | "warn" | "error";

/** debug in development, info otherwise — overridden by an explicit LOG_LEVEL. */
export function resolveLogLevel(nodeEnv: Env["NODE_ENV"], explicitLevel: LogLevel | undefined): LogLevel {
  if (explicitLevel) return explicitLevel;
  return nodeEnv === "development" ? "debug" : "info";
}

// Validated the same way env.ts validates these two fields, but independently of its full
// schema — the logger is constructed at module-load time, before every other required env
// var (DISCORD_BOT_TOKEN, etc.) is necessarily present, e.g. when only this module is
// imported in a test.
const nodeEnv = nodeEnvSchema.parse(process.env.NODE_ENV);
const explicitLevel = logLevelSchema.parse(process.env.LOG_LEVEL);

export const logger = pino({
  level: resolveLogLevel(nodeEnv, explicitLevel),
  transport: nodeEnv === "development" ? { target: "pino-pretty" } : undefined,
});
