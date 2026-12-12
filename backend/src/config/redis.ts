import Redis from "ioredis";

export const redisConnectionOptions = {
  host: process.env.REDIS_HOST || "localhost",
  port: Number(process.env.REDIS_PORT) || 6379,
  maxRetriesPerRequest: null as null,
};

export const redisClient = new Redis({
  host: redisConnectionOptions.host,
  port: redisConnectionOptions.port,
  maxRetriesPerRequest: null,
});

redisClient.on("error", (err) => {
  console.error("[Redis] Connection error:", err.message);
});