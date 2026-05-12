# CRM · Turismo Médico — con base de datos compartida

CRM kanban para seguimiento de leads, con persistencia real en **Upstash Redis** (gratis en Vercel).

## ¿Qué cambia respecto a la versión anterior?

- **Antes:** los datos se guardaban en `localStorage` del navegador. Cada usuario veía su propia copia.
- **Ahora:** los datos viven en una base Redis compartida. Tu equipo abre la URL desde cualquier dispositivo y ve los mismos leads en tiempo real.

## Tecnología

- Next.js 14 (App Router)
- Upstash Redis (vía la integración nativa de Vercel — antes "Vercel KV")
- React 18

---

## Pasos para desplegar (10 minutos · 100% gratis)

### 1. Sube el código a GitHub

```bash
cd crm-vercel-db
git init
git add .
git commit -m "CRM turismo medico inicial"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/crm-turismo-medico.git
git push -u origin main
```

> Si no usas terminal: ve a github.com → "New repository" → arrastra los archivos desde la web.

### 2. Crea el proyecto en Vercel

1. Entra a https://vercel.com/new
2. Click en "Import" sobre el repo que acabas de crear
3. Vercel detectará automáticamente que es Next.js
4. **NO hagas deploy todavía** — primero conectamos la base de datos

### 3. Conecta Upstash Redis (gratis)

1. En el dashboard del proyecto en Vercel, ve a la pestaña **"Storage"**
2. Click en **"Create Database"** → elige **"Marketplace"**
3. Busca **"Upstash"** → selecciona **"Redis"**
4. Plan: **Free** (256 MB, 10,000 comandos/día — más que suficiente)
5. Elige región: **us-east-1** (cercana a Panamá)
6. Click en **"Continue"** → **"Connect to project"**
7. Vercel inyecta automáticamente las variables de entorno (`KV_REST_API_URL` y `KV_REST_API_TOKEN`)

### 4. Despliega

1. Vuelve a la pestaña **"Deployments"** → click **"Redeploy"** sobre el primer deploy
2. (O simplemente haz un push a `main` y se redesplegará solo)
3. En ~30 segundos tendrás tu URL pública: `https://tu-proyecto.vercel.app`

### 5. Verifica

- La esquina superior izquierda debe decir **"Conectado a Redis"** (punto verde)
- Si dice **"Sin DB (modo demo)"** (punto rojo), revisa las variables de entorno en Settings → Environment Variables

---

## Pruebas locales (opcional)

```bash
npm install
# Crea un archivo .env.local con las dos variables que Vercel te dio:
# KV_REST_API_URL="https://xxx.upstash.io"
# KV_REST_API_TOKEN="AXXXXXXXX..."
npm run dev
```

Abre http://localhost:3000

---

## Funcionalidades

- **6 etapas del pipeline:** Registrado → Contestó / No contestó → Evaluación agendada → Presupuesto enviado → Seguimiento (procedimiento agendado)
- **Drag & drop** entre columnas — todos los cambios se sincronizan en Redis al instante
- **Botón "Nuevo lead"** o tecla `N` para abrir formulario
- **Notas por lead** con indicador visual (punto dorado)
- **Enlaces directos** a WhatsApp, correo y teléfono
- **Búsqueda en vivo** por nombre, correo o teléfono
- **Exportar CSV** con todos los leads y su estado actual
- **Eliminar lead** desde el detalle
- **Reiniciar** vuelve todos los leads al estado original (los 21 del CSV)
- **Indicador de sincronización** en el header

---

## Estructura

```
crm-vercel-db/
├── app/
│   ├── layout.js          # Layout raíz (fuentes, metadata)
│   ├── page.js            # Componente principal con todo el UI
│   ├── globals.css        # Estilos
│   ├── lib/
│   │   ├── redis.js       # Cliente Redis (Upstash)
│   │   └── seed.js        # 21 leads iniciales del CSV
│   └── api/
│       └── leads/
│           └── route.js   # API: GET, POST, PUT, DELETE
├── package.json
├── next.config.js
├── vercel.json
└── .gitignore
```

## Endpoints

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/leads` | Lista todos los leads |
| POST | `/api/leads` | Crea un lead nuevo |
| PUT | `/api/leads` | Actualiza un lead (body: `{id, ...campos}`) |
| DELETE | `/api/leads?id=xxx` | Elimina un lead |
| DELETE | `/api/leads?reset=1` | Reinicia al seed inicial |

## Consideraciones

- **Plan Hobby de Vercel = uso no comercial.** Para producción real con la clínica, considera Pro ($20/mes).
- **Sin autenticación.** Cualquiera con la URL puede ver y editar los leads. Para una demo está bien. Para producción agrega login (Clerk, NextAuth, o Vercel Authorization).
- **Sin sincronización en tiempo real.** Si dos personas editan a la vez, gana el último que guarda. Para colaboración real, considera agregar revalidación periódica o websockets.
- **Free tier de Upstash:** 10,000 comandos/día. Con uso normal (5 personas, cargas frecuentes) probablemente caben 500-1000 comandos diarios, sobra mucho.
