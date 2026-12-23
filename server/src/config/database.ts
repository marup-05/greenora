import mongoose from "mongoose";
import { env } from "./env.js";

type DatabaseStatus = "connected" | "connecting" | "disconnected";

const READY_STATE: Record<number, DatabaseStatus> = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnected",
};

let connectionPromise: Promise<void> | null = null;

export function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return Promise.resolve();
  }

  if (connectionPromise) {
    return connectionPromise;
  }

  if (!env.mongodbUri.trim()) {
    return Promise.reject(
      new Error("MONGODB_URI is not set in environment variables."),
    );
  }

  if (mongoose.connection.listenerCount("error") === 0) {
    mongoose.connection.on("error", (error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[database] MongoDB runtime error: ${message}`);
    });
  }

  connectionPromise = mongoose
    .connect(env.mongodbUri, {
      dbName: "greenora",
      serverSelectionTimeoutMS: 10000,
    })
    .then(() => {
      console.log(
        `[database] MongoDB Atlas connected (db: ${mongoose.connection.db?.databaseName ?? "greenora"}).`,
      );
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[database] MongoDB connection failed: ${message}`);
      throw error;
    })
    .finally(() => {
      connectionPromise = null;
    });

  return connectionPromise;
}

export function getDatabaseStatus(): DatabaseStatus {
  return READY_STATE[mongoose.connection.readyState] ?? "disconnected";
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
