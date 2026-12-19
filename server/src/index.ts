import { app } from "./app";
import { connectDatabase, disconnectDatabase } from "./config/database";
import { env } from "./config/env";

const server = app.listen(env.port, () => {
  console.log(
    `[server] Greenora API listening on http://localhost:${env.port} (${env.nodeEnv})`,
  );
  void connectDatabase().catch(() => {
    console.error("[server] Database connection failed in production; shutting down.");
    server.close(() => process.exit(1));
  });
});

async function shutdown(signal: string): Promise<void> {
  console.log(`[server] ${signal} received; shutting down.`);
  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
