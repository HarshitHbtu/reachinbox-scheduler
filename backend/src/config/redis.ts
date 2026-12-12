import Redis from "ioredis";

function buildRedisOptions() {
  const redisUrl = process.env.REDIS_URL;

  if (redisUrl) {
    const parsed = new URL(redisUrl);
    return {
      host: parsed.hostname,
      port: Number(parsed.port) || 6379,
      username: parsed.username || undefined,
      password: parsed.password || undefined,
      tls: parsed.protocol === "rediss:" ? {} : undefined,
      maxRetriesPerRequest: null as null,
    };
  }

  return {
    host: process.env.REDIS_HOST || "localhost",
    port: Number(process.env.REDIS_PORT) || 6379,
    maxRetriesPerRequest: null as null,
  };
}

export const redisConnectionOptions = buildRedisOptions();
export const redisClient = new Redis(redisConnectionOptions);

redisClient.on("error", (err) => {
  console.error("[Redis] Connection error:", err.message);
});