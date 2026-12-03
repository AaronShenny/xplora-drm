import app from "./app";
import { logger } from "./lib/logger";
import { getEvent } from "./lib/screenroom-store";
import { refreshProvider } from "./lib/vdocipher";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  void getEvent().then(() => refreshProvider()).catch(() => logger.warn("Screening initialization needs retry."));
});
