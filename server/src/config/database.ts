import mongoose from "mongoose";
import { env } from "./env.js";

type DatabaseStatus = "connected" | "connecting" | "disconnected";

const READY_STATE: Record<number, DatabaseStatus> = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnected",
};

export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }

  if (!env.mongodbUri.trim()) {
    throw new Error("MONGODB_URI is not set in environment variables.");
  }

  if (mongoose.connection.listenerCount("error") === 0) {
    mongoose.connection.on("error", (error) => {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[database] MongoDB runtime error: ${message}`);
    });
  }

  try {
    await mongoose.connect(env.mongodbUri, {
      dbName: "greenora",
      serverSelectionTimeoutMS: 10000,
    });
    console.log(
      `[database] MongoDB Atlas connected (db: ${mongoose.connection.db?.databaseName ?? "greenora"}).`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[database] MongoDB connection failed: ${message}`);
    throw error;
  }
}

export function getDatabaseStatus(): DatabaseStatus {
  return READY_STATE[mongoose.connection.readyState] ?? "disconnected";
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
