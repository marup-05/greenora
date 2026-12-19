import dotenv from "dotenv";

dotenv.config();

function parsePort(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 5000;
}

const port = parsePort(process.env.PORT);

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port,
  clientUrl: process.env.CLIENT_URL ?? "http://localhost:3000",
  serverUrl: process.env.SERVER_URL ?? `http://localhost:${port}`,
  mongodbUri: process.env.MONGODB_URI ?? "",
} as const;
