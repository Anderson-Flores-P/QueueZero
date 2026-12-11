# QueueZero

QueueZero es una aplicación web para gestionar filas virtuales. Está construida con Next.js y Supabase, con una experiencia para anfitriones y páginas públicas de turnos en desarrollo.

## Funcionalidades

- Registro e inicio de sesión de anfitriones con Supabase Auth.
- Panel privado que muestra la fila asociada a la cuenta y su estado.
- Rutas públicas de fila bajo `/q/[slug]` (actualmente muestran una página de disponibilidad próxima).
- Esquema de Supabase para negocios (`queues`) y turnos (`tickets`), con políticas RLS.
- Función SQL `create_atomic_ticket` para asignar números de turno de forma atómica, validando que la fila esté abierta y dentro del horario configurado.
- Bucket público `brand-logos` con permisos de carga por usuario.

## Requisitos

- Node.js compatible con Next.js 16.
- npm.
- Un proyecto de Supabase.

## Configuración

1. Instala las dependencias:

   ```bash
   npm install
   ```

2. Crea `.env.local` basándote en `.env.example` y agrega las credenciales de tu proyecto Supabase:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key
   ```

   El cliente de navegador también acepta `NEXT_PUBLIC_SUPABASE_ANON_KEY` como alternativa para la clave pública.

3. En el SQL Editor de Supabase, ejecuta [`supabase/schema.sql`](supabase/schema.sql) para crear las tablas, políticas, función, bucket y configuración de Realtime.

4. En la configuración de autenticación de Supabase, habilita el proveedor de correo y permite la URL de callback local `http://localhost:3000/auth/callback`.

## Desarrollo

Inicia el servidor de desarrollo:

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

## Scripts

| Comando | Descripción |
| --- | --- |
| `npm run dev` | Inicia Next.js en modo desarrollo. |
| `npm run build` | Genera la compilación de producción. |
| `npm run start` | Sirve la compilación de producción. |
| `npm run lint` | Ejecuta ESLint. |

## Rutas principales

| Ruta | Descripción |
| --- | --- |
| `/login` | Registro e inicio de sesión de anfitriones. |
| `/auth/callback` | Procesa la confirmación de correo de Supabase. |
| `/dashboard` | Panel privado del anfitrión. |
| `/q/[slug]` | Página pública de una fila. |

## Tecnologías

- Next.js 16 y React 19
- TypeScript
- Supabase Auth, PostgreSQL, Storage y Realtime
- Tailwind CSS 4
