import { Redis } from '@upstash/redis';

// Vercel inyecta las variables como KV_REST_API_URL / KV_REST_API_TOKEN
// cuando se conecta una base de Upstash Redis.
// Algunos casos las inyecta como UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN.
// Detectamos cualquiera de las dos.

const url   = process.env.KV_REST_API_URL   || process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

let redis = null;

if (url && token) {
  try {
    redis = new Redis({ url, token });
    console.log('[Redis] Cliente inicializado correctamente');
  } catch (e) {
    console.error('[Redis] Error al inicializar:', e.message);
  }
} else {
  console.warn('[Redis] Variables de entorno no encontradas. URL:', !!url, 'Token:', !!token);
}

export { redis };

export const LEADS_KEY = 'crm:leads:v1';
