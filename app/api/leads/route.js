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

function nowFormatted() {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  let h = now.getHours();
  const min = String(now.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return `${mm}/${dd}/${now.getFullYear()} ${h}:${min}${ampm}`;
}

function makeId() {
  return `lead_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`;
}

function normalizePhone(p) {
  return (p || '').replace(/\D/g, '');
}

function buildLead(input) {
  return {
    id: makeId(),
    fecha: (input.fecha || '').trim() || nowFormatted(),
    nombre: (input.nombre || '').trim(),
    email: (input.email || '').trim(),
    origen: (input.origen || 'Manual').trim(),
    formulario: (input.formulario || 'manual').trim(),
    canal: (input.canal || 'WhatsApp').trim(),
    etapa: input.etapa || 'registrado',
    telefono: (input.telefono || '').trim(),
    notas: (input.notas || '').trim(),
  };
}

// POST /api/leads — crear uno o varios (importación masiva)
// Body para uno: { nombre, email, telefono, ... }
// Body para varios: { leads: [ {...}, {...} ], skipDuplicates: true }
export async function POST(req) {
  try {
    const body = await req.json();

    // Importación masiva
    if (Array.isArray(body.leads)) {
      const existing = await getLeadsFromStore();
      const skipDuplicates = body.skipDuplicates !== false; // default true

      // Set de identificadores existentes para detectar duplicados
      const existingEmails = new Set(
        existing.map(l => (l.email || '').toLowerCase().trim()).filter(Boolean)
      );
      const existingPhones = new Set(
        existing.map(l => normalizePhone(l.telefono)).filter(Boolean)
      );

      let created = 0;
      let duplicates = 0;
      let skipped = 0;
      const newLeads = [];

      for (const raw of body.leads) {
        if (!raw.nombre || !raw.nombre.trim()) { skipped++; continue; }

        const email = (raw.email || '').toLowerCase().trim();
        const phone = normalizePhone(raw.telefono);

        // Detectar duplicado
        const isDup = (email && existingEmails.has(email)) ||
                      (phone && existingPhones.has(phone));

        if (isDup && skipDuplicates) {
          duplicates++;
          continue;
        }

        const lead = buildLead(raw);
        newLeads.push(lead);
        if (email) existingEmails.add(email);
        if (phone) existingPhones.add(phone);
        created++;
      }

      const merged = [...newLeads, ...existing];
      await saveLeadsToStore(merged);

      return NextResponse.json({
        leads: merged,
        summary: { created, duplicates, skipped, total: body.leads.length }
      });
    }

    // Lead individual
    if (!body.nombre || !body.nombre.trim()) {
      return NextResponse.json({ error: 'Nombre requerido' }, { status: 400 });
    }
    const newLead = buildLead(body);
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
