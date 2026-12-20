import type { Server } from "node:http";
import { app } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { env } from "./config/env.js";

let server: Server | null = null;

async function bootstrap(): Promise<void> {
  await connectDatabase();

  server = app.listen(env.port, () => {
    console.log(
      `[server] Greenora API listening on http://localhost:${env.port} (${env.nodeEnv})`,
    );
  });

  server.on("error", async (error) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[server] HTTP server error: ${message}`);
    await disconnectDatabase();
    process.exit(1);
  });
}

async function shutdown(signal: string): Promise<void> {
  console.log(`[server] ${signal} received; shutting down.`);

  if (!server) {
    await disconnectDatabase();
    process.exit(0);
  }

  server.close(async () => {
    await disconnectDatabase();
    process.exit(0);
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

void bootstrap().catch(async (error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[server] Startup aborted: ${message}`);
  await disconnectDatabase();
  process.exit(1);
});
