import { redisClient } from "../config/redis";

function getHourWindowKey(date: Date): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  return `${yyyy}${mm}${dd}${hh}`;
}

function getNextHourStart(date: Date): Date {
  const next = new Date(date);
  next.setUTCMinutes(0, 0, 0);
  next.setUTCHours(next.getUTCHours() + 1);
  return next;
}

// Atomic Lua script: increments only if current count < limit
const CONSUME_SLOT_LUA = `
local current = tonumber(redis.call("GET", KEYS[1]) or "0")
local limit = tonumber(ARGV[1])
local ttl = tonumber(ARGV[2])

if current >= limit then
  return {0, current}
end

local updated = redis.call("INCR", KEYS[1])
if updated == 1 then
  redis.call("EXPIRE", KEYS[1], ttl)
end

return {1, updated}
`;

export interface RateLimitResult {
  allowed: boolean;
  currentCount: number;
  windowKey: string;
  nextRunAt?: Date;
}

export async function consumeHourlySlot(
  senderId: string,
  hourlyLimit: number,
  minDelayMs: number
): Promise<RateLimitResult> {
  const now = new Date();
  const windowKey = getHourWindowKey(now);
  const counterKey = `rate_limit:sender:${senderId}:${windowKey}`;

  const [allowedFlag, currentCount] = (await redisClient.eval(
    CONSUME_SLOT_LUA,
    1,
    counterKey,
    String(hourlyLimit),
    "3700"
  )) as [number, number];

  if (allowedFlag === 1) {
    return { allowed: true, currentCount, windowKey };
  }

  // Limit reached: allocate an ordered slot in the next available hour(s)
  const nextHour = getNextHourStart(now);
  const nextHourKey = getHourWindowKey(nextHour);
  const overflowKey = `rate_limit:overflow:${senderId}:${nextHourKey}`;

  const slotIndex = await redisClient.incr(overflowKey);
  if (slotIndex === 1) {
    await redisClient.expire(overflowKey, 86400);
  }

  // Spill cleanly into subsequent hours if overflow exceeds hourlyLimit
  const hourOffset = Math.floor((slotIndex - 1) / Math.max(1, hourlyLimit));
  const positionInHour = (slotIndex - 1) % Math.max(1, hourlyLimit);
  const targetTimestamp =
    nextHour.getTime() + hourOffset * 3_600_000 + positionInHour * minDelayMs;

  return {
    allowed: false,
    currentCount,
    windowKey,
    nextRunAt: new Date(targetTimestamp),
  };
}

// Ensures Slack is notified only once per sender per hour window
export async function claimSlackNotificationLock(
  senderId: string,
  windowKey: string
): Promise<boolean> {
  const lockKey = `rate_limit:slack_notified:${senderId}:${windowKey}`;
  const result = await redisClient.set(lockKey, "1", "EX", 3700, "NX");
  return result === "OK";
}