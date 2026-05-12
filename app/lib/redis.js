import { Redis } from '@upstash/redis';

// Upstash Redis lee automáticamente KV_REST_API_URL y KV_REST_API_TOKEN
// (o UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN) del entorno.
let redis = null;

try {
  // Redis.fromEnv() detecta automáticamente las variables de entorno
  if (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL) {
    redis = Redis.fromEnv();
  }
} catch (e) {
  console.warn('Redis no configurado:', e.message);
}

export { redis };

export const LEADS_KEY = 'crm:leads:v1';
