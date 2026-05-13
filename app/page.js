'use client';

import { useEffect, useState, useCallback, useRef } from 'react';

const STAGES = [
  { key: 'registrado',   title: 'Registrado',           sub: '01 · Entrada',       color: 'var(--col-1)' },
  { key: 'contesto',     title: 'Contestó',             sub: '02 · Engagement',    color: 'var(--col-2)' },
  { key: 'no_contesto',  title: 'No contestó',          sub: '02 · Sin respuesta', color: 'var(--col-5)' },
  { key: 'evaluacion',   title: 'Evaluación agendada',  sub: '03 · Diagnóstico',   color: 'var(--col-3)' },
  { key: 'presupuesto',  title: 'Presupuesto enviado',  sub: '04 · Propuesta',     color: 'var(--col-4)' },
  { key: 'seguimiento',  title: 'Seguimiento · Procedimiento agendado', sub: '05 · Conversión', color: 'var(--col-6)' },
];
const STAGE_MAP = Object.fromEntries(STAGES.map(s => [s.key, s]));

function escapeHtml(s) {
  return String(s ?? '');
}

export default function Page() {
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [persistent, setPersistent] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ etapa: 'registrado', notas: '' });
  const [showNewModal, setShowNewModal] = useState(false);
  const [newForm, setNewForm] = useState(defaultNewForm());
  const [importState, setImportState] = useState(null); // null | {filename, parsedLeads, mapping, headers, raw}
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState('');
  const [newCardId, setNewCardId] = useState(null);
  const toastTimer = useRef(null);
  const draggedId = useRef(null);

  function defaultNewForm() {
    return {
      nombre: '',
      telefono: '',
      email: '',
      origen: 'Pagada',
      canal: 'WhatsApp',
      etapa: 'registrado',
      notas: '',
    };
  }

  // Cargar inicial
  useEffect(() => {
    fetch('/api/leads')
      .then(r => r.json())
      .then(d => {
        setLeads(d.leads || []);
        setPersistent(!!d.persistent);
        setLoading(false);
      })
      .catch(e => {
        showToast('Error al cargar: ' + e.message);
        setLoading(false);
      });
  }, []);

  function showToast(msg) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2400);
  }

  async function updateLead(id, changes) {
    setSyncing(true);
    try {
      const res = await fetch('/api/leads', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...changes }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');
      setLeads(data.leads);
      return data.lead;
    } catch (e) {
      showToast('Error: ' + e.message);
    } finally {
      setSyncing(false);
    }
  }

  async function createLead(payload) {
    setSyncing(true);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');
      setLeads(data.leads);
      setNewCardId(data.lead.id);
      setTimeout(() => setNewCardId(null), 600);
      return data.lead;
    } catch (e) {
      showToast('Error: ' + e.message);
      return null;
    } finally {
      setSyncing(false);
    }
  }

  async function deleteLead(id) {
    setSyncing(true);
    try {
      const res = await fetch(`/api/leads?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');
      setLeads(data.leads);
    } catch (e) {
      showToast('Error: ' + e.message);
    } finally {
      setSyncing(false);
    }
  }

  async function resetAll() {
    if (!confirm('¿Reiniciar todos los leads al estado original?\nSe perderán las notas, movimientos y leads agregados manualmente.')) return;
    setSyncing(true);
    try {
      const res = await fetch('/api/leads?reset=1', { method: 'DELETE' });
      const data = await res.json();
      setLeads(data.leads || []);
      showToast('Reiniciado');
    } catch (e) {
      showToast('Error: ' + e.message);
    } finally {
      setSyncing(false);
    }
  }

  function matchesSearch(lead) {
    if (!searchTerm) return true;
    const q = searchTerm.toLowerCase();
    return (
      (lead.nombre || '').toLowerCase().includes(q) ||
      (lead.email || '').toLowerCase().includes(q) ||
      (lead.telefono || '').toLowerCase().includes(q)
    );
  }

  function onDragStart(e, id) {
    draggedId.current = id;
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
  }

  async function onDrop(e, stageKey) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');
    const id = e.dataTransfer.getData('text/plain') || draggedId.current;
    if (!id) return;
    const lead = leads.find(l => l.id === id);
    if (!lead || lead.etapa === stageKey) return;
    await updateLead(id, { etapa: stageKey });
    showToast(`${lead.nombre} → ${STAGE_MAP[stageKey].title}`);
  }

  function openEdit(lead) {
    setEditingId(lead.id);
    setEditForm({ etapa: lead.etapa, notas: lead.notas || '' });
  }

  async function saveEdit() {
    const lead = leads.find(l => l.id === editingId);
    if (!lead) return;
    const stageChanged = lead.etapa !== editForm.etapa;
    await updateLead(editingId, { etapa: editForm.etapa, notas: editForm.notas.trim() });
    setEditingId(null);
    showToast(stageChanged ? `Movido a ${STAGE_MAP[editForm.etapa].title}` : 'Cambios guardados');
  }

  async function confirmDelete() {
    const lead = leads.find(l => l.id === editingId);
    if (!lead) return;
    if (!confirm(`¿Eliminar a ${lead.nombre}? Esta acción no se puede deshacer.`)) return;
    await deleteLead(editingId);
    setEditingId(null);
    showToast('Lead eliminado');
  }

  async function saveNew() {
    if (!newForm.nombre.trim()) {
      showToast('El nombre es obligatorio');
      return;
    }
    const created = await createLead(newForm);
    if (created) {
      setShowNewModal(false);
      setNewForm(defaultNewForm());
      showToast(`${created.nombre} agregado`);
    }
  }

  // Estadísticas
  const total = leads.length;
  const enProceso = leads.filter(l => ['contesto', 'evaluacion', 'presupuesto'].includes(l.etapa)).length;
  const conversion = leads.filter(l => l.etapa === 'seguimiento').length;
  const tasa = total > 0 ? Math.round((conversion / total) * 100) : 0;

  // Export CSV
  function exportCSV() {
    const headers = ['Fecha', 'Nombre', 'Email', 'Telefono', 'Origen', 'Canal', 'Etapa', 'Notas'];
    const rows = leads.map(l => [
      l.fecha, l.nombre, l.email, l.telefono, l.origen, l.canal,
      STAGE_MAP[l.etapa]?.title || l.etapa,
      (l.notas || '').replace(/\n/g, ' '),
    ]);
    const csv = '\uFEFF' + [headers, ...rows]
      .map(r => r.map(c => `"${String(c || '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crm_leads_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV descargado');
  }

  // ─── IMPORT CSV ──────────────────────────────────────────
  function parseCSVText(text) {
    // Quitar BOM
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

    const rows = [];
    let cur = '';
    let row = [];
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (c === '"' && next === '"') { cur += '"'; i++; }
        else if (c === '"') { inQuotes = false; }
        else { cur += c; }
      } else {
        if (c === '"') { inQuotes = true; }
        else if (c === ',') { row.push(cur); cur = ''; }
        else if (c === '\n' || c === '\r') {
          if (c === '\r' && next === '\n') i++;
          row.push(cur);
          if (row.some(v => v.trim() !== '')) rows.push(row);
          row = []; cur = '';
        }
        else { cur += c; }
      }
    }
    if (cur || row.length) {
      row.push(cur);
      if (row.some(v => v.trim() !== '')) rows.push(row);
    }
    return rows;
  }

  // Diccionario de detección de columnas comunes
  const FIELD_ALIASES = {
    nombre:    ['nombre', 'name', 'full name', 'nombre completo', 'first name', 'lead name', 'cliente'],
    email:     ['email', 'correo', 'correo electrónico', 'correo electronico', 'e-mail', 'mail'],
    telefono:  ['telefono', 'teléfono', 'phone', 'phone number', 'whatsapp', 'celular', 'movil', 'móvil', 'numero', 'número', 'número de whatsapp'],
    fecha:     ['fecha', 'fecha de creación', 'fecha de creacion', 'created', 'created at', 'created time', 'date', 'created_time'],
    origen:    ['origen', 'source', 'origin', 'campaña', 'campaign', 'ad name', 'fuente'],
    canal:     ['canal', 'channel', 'platform', 'plataforma'],
    formulario:['formulario', 'form', 'form name', 'form_name'],
    notas:     ['notas', 'notes', 'comentarios', 'comments', 'observaciones'],
  };

  function autoDetectMapping(headers) {
    const mapping = {};
    const used = new Set();
    headers.forEach((h, idx) => {
      const norm = (h || '').toLowerCase().trim();
      for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
        if (mapping[field] !== undefined) continue;
        if (aliases.includes(norm)) {
          mapping[field] = idx;
          used.add(idx);
          break;
        }
      }
    });
    return mapping;
  }

  function handleCSVFile(file) {
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const text = ev.target.result;
        const rows = parseCSVText(text);
        if (rows.length < 2) {
          showToast('El CSV está vacío o no tiene datos');
          return;
        }
        const headers = rows[0].map(h => h.trim());
        const dataRows = rows.slice(1);
        const mapping = autoDetectMapping(headers);

        const parsedLeads = applyMapping(dataRows, mapping);

        setImportState({
          filename: file.name,
          totalRows: dataRows.length,
          headers,
          mapping,
          rawRows: dataRows, // guardamos para re-mapeo
          parsedLeads,
        });
      } catch (err) {
        console.error(err);
        showToast('Error al leer el CSV: ' + err.message);
      }
    };
    reader.readAsText(file, 'UTF-8');
  }

  function applyMapping(rows, mapping) {
    return rows.map(row => ({
      nombre:    mapping.nombre !== undefined    ? (row[mapping.nombre] || '').trim() : '',
      email:     mapping.email !== undefined     ? (row[mapping.email] || '').trim() : '',
      telefono:  mapping.telefono !== undefined  ? (row[mapping.telefono] || '').trim() : '',
      fecha:     mapping.fecha !== undefined     ? (row[mapping.fecha] || '').trim() : '',
      origen:    mapping.origen !== undefined    ? (row[mapping.origen] || '').trim() || 'Importado' : 'Importado',
      canal:     mapping.canal !== undefined     ? (row[mapping.canal] || '').trim() : '',
      formulario:mapping.formulario !== undefined? (row[mapping.formulario] || '').trim() : 'csv',
      notas:     mapping.notas !== undefined     ? (row[mapping.notas] || '').trim() : '',
    })).filter(l => l.nombre);
  }

  function onImportFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    handleCSVFile(file);
    e.target.value = ''; // permitir re-seleccionar el mismo archivo
  }

  function updateMapping(field, value) {
    if (!importState) return;
    const newMapping = { ...importState.mapping };
    if (value === '' || value === null) {
      delete newMapping[field];
    } else {
      newMapping[field] = parseInt(value, 10);
    }
    // Reconstruir parsedLeads con el nuevo mapping
    // Necesitamos re-leer las filas - las guardamos también
    setImportState({ ...importState, mapping: newMapping });
  }

  async function confirmImport() {
    if (!importState || importState.parsedLeads.length === 0) return;
    setImporting(true);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          leads: importState.parsedLeads,
          skipDuplicates: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error');
      setLeads(data.leads);
      setImportState(null);
      const s = data.summary;
      showToast(`Importados ${s.created} · ${s.duplicates} duplicados omitidos`);
    } catch (e) {
      showToast('Error al importar: ' + e.message);
    } finally {
      setImporting(false);
    }
  }

  // Keyboard
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') {
        setEditingId(null);
        setShowNewModal(false);
      }
      if (e.key === 'n' && !e.metaKey && !e.ctrlKey &&
          !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        setShowNewModal(true);
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (loading) {
    return <div className="loading">Cargando pipeline…</div>;
  }

  const editingLead = editingId ? leads.find(l => l.id === editingId) : null;

  return (
    <div className="app">
      <div className="header">
        <div className="header-left">
          <div className="eyebrow">
            <span>Pipeline · Turismo médico</span>
            <span className="sync-badge">
              <span className={`sync-dot ${syncing ? 'syncing' : persistent ? '' : 'local'}`}></span>
              {syncing ? 'Sincronizando' : persistent ? 'Conectado a Redis' : 'Sin DB (modo demo)'}
            </span>
          </div>
          <h1>
            Seguimiento de <em>leads</em>
          </h1>
        </div>
        <div className="header-right">
          <div className="stat">
            <div className="stat-num">{total}</div>
            <div className="stat-label">Leads totales</div>
          </div>
          <div className="stat">
            <div className="stat-num">{enProceso}</div>
            <div className="stat-label">En proceso</div>
          </div>
          <div className="stat">
            <div className="stat-num">{conversion}</div>
            <div className="stat-label">Agendados</div>
          </div>
          <div className="stat">
            <div className="stat-num">
              {tasa}
              <span style={{ fontSize: 16, color: 'var(--muted)' }}>%</span>
            </div>
            <div className="stat-label">Conversión</div>
          </div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search">
          <input
            type="text"
            placeholder="Buscar por nombre, correo o teléfono…"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
        <button className="btn btn-primary btn-icon" onClick={() => setShowNewModal(true)}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M8 3v10M3 8h10" />
          </svg>
          Nuevo lead
        </button>
        <button className="btn" onClick={exportCSV}>Exportar CSV</button>
        <label className="btn" style={{ cursor: 'pointer' }}>
          Importar CSV
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={onImportFileChange}
            style={{ display: 'none' }}
          />
        </label>
        <button className="btn btn-danger" onClick={resetAll}>Reiniciar</button>
      </div>

      <div className="board">
        {STAGES.map(stage => {
          const filtered = leads.filter(l => l.etapa === stage.key && matchesSearch(l));
          return (
            <div key={stage.key} className="column">
              <div className="col-header" style={{ '--col-color': stage.color }}>
                <div className="col-title-row">
                  <div className="col-title">{stage.title}</div>
                  <div className="col-count">{filtered.length}</div>
                </div>
                <div className="col-sub">{stage.sub}</div>
              </div>
              <div
                className="col-body"
                onDragOver={e => {
                  e.preventDefault();
                  e.currentTarget.classList.add('drag-over');
                }}
                onDragLeave={e => e.currentTarget.classList.remove('drag-over')}
                onDrop={e => onDrop(e, stage.key)}
              >
                {filtered.length === 0 ? (
                  <div className="empty">— vacío —</div>
                ) : (
                  filtered.map(lead => (
                    <LeadCard
                      key={lead.id}
                      lead={lead}
                      isNew={lead.id === newCardId}
                      onDragStart={onDragStart}
                      onClick={() => openEdit(lead)}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal editar */}
      {editingLead && (
        <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && setEditingId(null)}>
          <div className="modal">
            <h2>{editingLead.nombre || 'Sin nombre'}</h2>
            <div className="modal-stage">{STAGE_MAP[editingLead.etapa]?.title}</div>

            <div className="modal-field">
              <span className="modal-label">Correo electrónico</span>
              <div className="modal-value">
                {editingLead.email ? (
                  <a href={`mailto:${editingLead.email}`}>{editingLead.email}</a>
                ) : '—'}
              </div>
            </div>
            <div className="modal-field">
              <span className="modal-label">Teléfono</span>
              <div className="modal-value">
                {editingLead.telefono ? (
                  <>
                    <a href={`tel:${editingLead.telefono}`}>{editingLead.telefono}</a>
                    {' · '}
                    <a
                      href={`https://wa.me/${editingLead.telefono.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      WhatsApp
                    </a>
                  </>
                ) : '—'}
              </div>
            </div>
            <div className="modal-field">
              <span className="modal-label">Origen / Canal</span>
              <div className="modal-value">
                {[editingLead.origen, editingLead.canal].filter(Boolean).join(' · ') || '—'}
              </div>
            </div>
            <div className="modal-field">
              <span className="modal-label">Fecha de creación</span>
              <div className="modal-value">{editingLead.fecha || '—'}</div>
            </div>

            <div className="modal-field">
              <span className="modal-label">Etapa</span>
              <select
                value={editForm.etapa}
                onChange={e => setEditForm({ ...editForm, etapa: e.target.value })}
              >
                {STAGES.map(s => (
                  <option key={s.key} value={s.key}>{s.title}</option>
                ))}
              </select>
            </div>

            <div className="modal-field">
              <span className="modal-label">Notas de seguimiento</span>
              <textarea
                value={editForm.notas}
                onChange={e => setEditForm({ ...editForm, notas: e.target.value })}
                placeholder="Comentarios, fechas, presupuesto, próximos pasos…"
              />
            </div>

            <div className="modal-actions">
              <button className="btn btn-danger" onClick={confirmDelete}>Eliminar</button>
              <div className="modal-actions-right">
                <button className="btn" onClick={() => setEditingId(null)}>Cerrar</button>
                <button className="btn btn-primary" onClick={saveEdit}>Guardar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal nuevo */}
      {showNewModal && (
        <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && setShowNewModal(false)}>
          <div className="modal">
            <h2>Nuevo lead</h2>
            <div className="modal-stage">Agregar manualmente al pipeline</div>

            <div className="modal-field">
              <span className="modal-label">Nombre completo<span className="modal-required">*</span></span>
              <input
                type="text"
                autoFocus
                value={newForm.nombre}
                onChange={e => setNewForm({ ...newForm, nombre: e.target.value })}
                placeholder="Nombre y apellido"
              />
            </div>
            <div className="modal-field">
              <span className="modal-label">Teléfono / WhatsApp</span>
              <input
                type="tel"
                value={newForm.telefono}
                onChange={e => setNewForm({ ...newForm, telefono: e.target.value })}
                placeholder="+507 6000 0000"
              />
            </div>
            <div className="modal-field">
              <span className="modal-label">Correo electrónico</span>
              <input
                type="email"
                value={newForm.email}
                onChange={e => setNewForm({ ...newForm, email: e.target.value })}
                placeholder="correo@ejemplo.com"
              />
            </div>
            <div className="modal-field">
              <span className="modal-label">Origen</span>
              <select
                value={newForm.origen}
                onChange={e => setNewForm({ ...newForm, origen: e.target.value })}
              >
                <option>Pagada</option>
                <option>Orgánica</option>
                <option>Referido</option>
                <option>WhatsApp directo</option>
                <option>Llamada</option>
                <option>Otro</option>
              </select>
            </div>
            <div className="modal-field">
              <span className="modal-label">Canal de contacto</span>
              <select
                value={newForm.canal}
                onChange={e => setNewForm({ ...newForm, canal: e.target.value })}
              >
                <option>WhatsApp</option>
                <option>Correo electrónico</option>
                <option>Llamada</option>
                <option>Presencial</option>
              </select>
            </div>
            <div className="modal-field">
              <span className="modal-label">Etapa inicial</span>
              <select
                value={newForm.etapa}
                onChange={e => setNewForm({ ...newForm, etapa: e.target.value })}
              >
                {STAGES.map(s => (
                  <option key={s.key} value={s.key}>{s.title}</option>
                ))}
              </select>
            </div>
            <div className="modal-field">
              <span className="modal-label">Notas iniciales</span>
              <textarea
                value={newForm.notas}
                onChange={e => setNewForm({ ...newForm, notas: e.target.value })}
                placeholder="Procedimiento de interés, fechas tentativas, observaciones…"
              />
            </div>

            <div className="modal-actions">
              <div />
              <div className="modal-actions-right">
                <button className="btn" onClick={() => setShowNewModal(false)}>Cancelar</button>
                <button className="btn btn-primary" onClick={saveNew} disabled={syncing}>
                  {syncing ? 'Guardando…' : 'Crear lead'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: importar CSV */}
      {importState && (
        <div className="modal-backdrop" onClick={e => e.target === e.currentTarget && !importing && setImportState(null)}>
          <div className="modal" style={{ maxWidth: 640 }}>
            <h2>Importar CSV</h2>
            <div className="modal-stage">{importState.filename} · {importState.totalRows} filas detectadas</div>

            <div style={{ background: 'var(--bg-darker)', padding: 12, borderRadius: 6, marginBottom: 16, fontSize: 12, color: 'var(--ink-soft)' }}>
              Confirma a qué campo del CRM corresponde cada columna del CSV. Los duplicados (por correo o teléfono) se omiten automáticamente.
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
              {[
                { key: 'nombre',    label: 'Nombre *', required: true },
                { key: 'telefono',  label: 'Teléfono / WhatsApp' },
                { key: 'email',     label: 'Correo electrónico' },
                { key: 'fecha',     label: 'Fecha de creación' },
                { key: 'origen',    label: 'Origen' },
                { key: 'canal',     label: 'Canal' },
                { key: 'formulario',label: 'Formulario' },
                { key: 'notas',     label: 'Notas' },
              ].map(field => (
                <div key={field.key} className="modal-field" style={{ marginBottom: 0 }}>
                  <span className="modal-label">{field.label}</span>
                  <select
                    value={importState.mapping[field.key] ?? ''}
                    onChange={e => {
                      const value = e.target.value;
                      const newMapping = { ...importState.mapping };
                      if (value === '') delete newMapping[field.key];
                      else newMapping[field.key] = parseInt(value, 10);
                      setImportState({
                        ...importState,
                        mapping: newMapping,
                        parsedLeads: applyMapping(importState.rawRows, newMapping),
                      });
                    }}
                  >
                    <option value="">— No mapear —</option>
                    {importState.headers.map((h, idx) => (
                      <option key={idx} value={idx}>{h || `Columna ${idx + 1}`}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            {/* Preview de primeros 3 leads */}
            {importState.parsedLeads.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div className="modal-label">Vista previa (primeros 3)</div>
                <div style={{ background: 'var(--bg)', borderRadius: 6, padding: 10, fontSize: 12, fontFamily: 'JetBrains Mono, monospace' }}>
                  {importState.parsedLeads.slice(0, 3).map((l, i) => (
                    <div key={i} style={{ marginBottom: 6, color: 'var(--ink-soft)' }}>
                      <strong style={{ color: 'var(--ink)' }}>{l.nombre || '(sin nombre)'}</strong>
                      {l.email && ` · ${l.email}`}
                      {l.telefono && ` · ${l.telefono}`}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 16 }}>
              Se importarán <strong style={{ color: 'var(--ink)' }}>{importState.parsedLeads.length}</strong> leads
              {importState.totalRows > importState.parsedLeads.length &&
                ` (${importState.totalRows - importState.parsedLeads.length} filas sin nombre se omitirán)`}.
              Todos entrarán en la columna <strong style={{ color: 'var(--ink)' }}>Registrado</strong>.
            </div>

            <div className="modal-actions">
              <div />
              <div className="modal-actions-right">
                <button className="btn" onClick={() => setImportState(null)} disabled={importing}>Cancelar</button>
                <button className="btn btn-primary" onClick={confirmImport} disabled={importing || importState.parsedLeads.length === 0}>
                  {importing ? 'Importando…' : `Importar ${importState.parsedLeads.length} leads`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}

function LeadCard({ lead, isNew, onDragStart, onClick }) {
  const phone = lead.telefono || '—';
  const email = lead.email || '—';
  const dateShort = lead.fecha ? lead.fecha.split(' ')[0] : '';

  return (
    <div
      className={`card${isNew ? ' new-card' : ''}`}
      draggable
      onDragStart={e => {
        e.currentTarget.classList.add('dragging');
        onDragStart(e, lead.id);
      }}
      onDragEnd={e => e.currentTarget.classList.remove('dragging')}
      onClick={onClick}
    >
      {lead.notas && <div className="card-note-indicator" title="Tiene nota" />}
      <div className="card-name">{lead.nombre || 'Sin nombre'}</div>
      <div className="card-meta">
        <div className="card-meta-row" title={email}>
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
            <rect x="2" y="3.5" width="12" height="9" rx="1" />
            <path d="m2.5 4.5 5.5 4 5.5-4" />
          </svg>
          <span>{email}</span>
        </div>
        <div className="card-meta-row">
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4">
            <path d="M3.5 2.5h3l1.5 3.5-2 1c.8 1.7 2.1 3 3.8 3.8l1-2 3.5 1.5v3a1 1 0 0 1-1 1A11 11 0 0 1 2.5 3.5a1 1 0 0 1 1-1z" />
          </svg>
          <span>{phone}</span>
        </div>
      </div>
      <div className="card-footer">
        <div className="card-date">{dateShort}</div>
        <div className="card-tag">{(lead.origen || '').toUpperCase()}</div>
      </div>
    </div>
  );
}
