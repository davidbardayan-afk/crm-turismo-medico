import { NextResponse } from 'next/server';
import { redis, LEADS_KEY } from '../../lib/redis';
import { SEED_LEADS } from '../../lib/seed';

// Vercel: forzar runtime Node.js (no edge) para compatibilidad con @upstash/redis REST
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function getLeadsFromStore() {
  if (!redis) {
    // Sin Redis configurado → devolver seed (modo demo)
    return SEED_LEADS.map(l => ({ ...l }));
  }
  const stored = await redis.get(LEADS_KEY);
  if (stored && Array.isArray(stored) && stored.length >= 0) {
    return stored;
  }
  // Primera vez: cargar seed en Redis
  const initial = SEED_LEADS.map(l => ({ ...l }));
  await redis.set(LEADS_KEY, initial);
  return initial;
}

async function saveLeadsToStore(leads) {
  if (!redis) return false;
  await redis.set(LEADS_KEY, leads);
  return true;
}

// GET /api/leads — lista todos
export async function GET() {
  try {
    const leads = await getLeadsFromStore();
    return NextResponse.json({ leads, persistent: !!redis });
  } catch (e) {
    return NextResponse.json({ error: e.message, leads: [] }, { status: 500 });
  }
}

// POST /api/leads — crear nuevo
export async function POST(req) {
  try {
    const body = await req.json();
    if (!body.nombre || !body.nombre.trim()) {
      return NextResponse.json({ error: 'Nombre requerido' }, { status: 400 });
    }
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    let h = now.getHours();
    const min = String(now.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    const fecha = `${mm}/${dd}/${now.getFullYear()} ${h}:${min}${ampm}`;

    const newLead = {
      id: `lead_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
      fecha,
      nombre: body.nombre.trim(),
      email: (body.email || '').trim(),
      origen: body.origen || 'Manual',
      formulario: 'manual',
      canal: body.canal || 'WhatsApp',
      etapa: body.etapa || 'registrado',
      telefono: (body.telefono || '').trim(),
      notas: (body.notas || '').trim(),
    };

    const leads = await getLeadsFromStore();
    leads.unshift(newLead);
    await saveLeadsToStore(leads);
    return NextResponse.json({ lead: newLead, leads });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// PUT /api/leads — actualizar (body: { id, ...campos a cambiar })
export async function PUT(req) {
  try {
    const body = await req.json();
    if (!body.id) {
      return NextResponse.json({ error: 'id requerido' }, { status: 400 });
    }
    const leads = await getLeadsFromStore();
    const idx = leads.findIndex(l => l.id === body.id);
    if (idx === -1) {
      return NextResponse.json({ error: 'Lead no encontrado' }, { status: 404 });
    }
    leads[idx] = { ...leads[idx], ...body };
    await saveLeadsToStore(leads);
    return NextResponse.json({ lead: leads[idx], leads });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// DELETE /api/leads?id=... — eliminar uno, o ?reset=1 para reiniciar
export async function DELETE(req) {
  try {
    const { searchParams } = new URL(req.url);
    if (searchParams.get('reset') === '1') {
      const fresh = SEED_LEADS.map(l => ({ ...l }));
      await saveLeadsToStore(fresh);
      return NextResponse.json({ leads: fresh, reset: true });
    }
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'id requerido' }, { status: 400 });
    }
    const leads = await getLeadsFromStore();
    const filtered = leads.filter(l => l.id !== id);
    await saveLeadsToStore(filtered);
    return NextResponse.json({ leads: filtered });
  } catch (e) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
