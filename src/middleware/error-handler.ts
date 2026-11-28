import type { ErrorHandler } from "hono";
import { AppError, toErrorBody } from "../lib/errors";
import { logger } from "../logger";

const log = logger.child({ module: "error-handler" });

export const errorHandler: ErrorHandler = (error, c) => {
  const status = error instanceof AppError ? error.status : 500;
  if (status >= 500) {
    log.error({ error }, "Unhandled error");
  }
  return c.json(toErrorBody(error), status);
};
