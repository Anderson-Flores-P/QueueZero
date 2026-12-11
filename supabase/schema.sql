-- QueueZero: base inicial para Supabase. Puede volver a ejecutarse sin duplicar objetos.
create extension if not exists pgcrypto;

create table if not exists public.queues (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users (id) on delete cascade,
  slug text not null unique,
  business_name text not null,
  description text,
  logo_url text,
  lat double precision,
  lng double precision,
  radius_meters integer default 500,
  enforce_geofence boolean default true,
  opens_at time not null default '08:00',
  closes_at time not null default '18:00',
  last_ticket_seq integer default 0,
  is_open boolean default true,
  created_at timestamptz default now()
);

create table if not exists public.tickets (
  id uuid primary key default gen_random_uuid(),
  queue_id uuid not null references public.queues (id) on delete cascade,
  ticket_number integer not null,
  ticket_code text not null,
  customer_name text not null,
  status text not null check (status in ('waiting', 'called', 'completed', 'no_show')),
  created_at timestamptz default now(),
  called_at timestamptz,
  completed_at timestamptz,
  constraint tickets_queue_ticket_number_key unique (queue_id, ticket_number),
  constraint tickets_queue_ticket_code_key unique (queue_id, ticket_code)
);

create index if not exists tickets_queue_created_at_idx on public.tickets (queue_id, created_at);
create index if not exists tickets_queue_status_idx on public.tickets (queue_id, status);

alter table public.queues enable row level security;
alter table public.tickets enable row level security;

drop policy if exists "Anyone can read queues" on public.queues;
create policy "Anyone can read queues" on public.queues
  for select to anon, authenticated using (true);

drop policy if exists "Owners can create their queue" on public.queues;
create policy "Owners can create their queue" on public.queues
  for insert to authenticated with check ((select auth.uid()) = owner_id);

drop policy if exists "Owners can update their queue" on public.queues;
create policy "Owners can update their queue" on public.queues
  for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Anyone can read tickets" on public.tickets;
create policy "Anyone can read tickets" on public.tickets
  for select to anon, authenticated using (true);

drop policy if exists "Queue owners can update tickets" on public.tickets;
create policy "Queue owners can update tickets" on public.tickets
  for update to authenticated
  using (exists (
    select 1 from public.queues q
    where q.id = tickets.queue_id and q.owner_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.queues q
    where q.id = tickets.queue_id and q.owner_id = (select auth.uid())
  ));

grant select on public.queues, public.tickets to anon, authenticated;
grant insert, update on public.queues to authenticated;
grant update on public.tickets to authenticated;

-- SECURITY DEFINER permite insertar el ticket sin abrir INSERT directo sobre tickets.
-- La función solo modifica una fila de cola existente y serializa asignaciones por cola.
create or replace function public.create_atomic_ticket(
  p_queue_id uuid,
  p_customer_name text
)
returns public.tickets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_queue public.queues%rowtype;
  v_now time;
  v_ticket public.tickets%rowtype;
  v_number integer;
begin
  if p_customer_name is null or length(btrim(p_customer_name)) = 0 then
    raise exception 'El nombre del cliente es obligatorio.' using errcode = '22023';
  end if;

  select q.* into v_queue
  from public.queues q
  where q.id = p_queue_id
  for update;

  if not found then
    raise exception 'La fila no existe.' using errcode = 'P0002';
  end if;
  if v_queue.is_open is distinct from true then
    raise exception 'La fila está cerrada.' using errcode = '55000';
  end if;

  v_now := (now() at time zone 'America/El_Salvador')::time;
  if (v_queue.opens_at <= v_queue.closes_at and v_now not between v_queue.opens_at and v_queue.closes_at)
     or (v_queue.opens_at > v_queue.closes_at and v_now > v_queue.closes_at and v_now < v_queue.opens_at) then
    raise exception 'La fila está fuera del horario de atención.' using errcode = '55000';
  end if;

  v_number := v_queue.last_ticket_seq + 1;
  update public.queues set last_ticket_seq = v_number where id = v_queue.id;

  insert into public.tickets (queue_id, ticket_number, ticket_code, customer_name, status)
  values (v_queue.id, v_number, 'T-' || lpad(v_number::text, 3, '0'), btrim(p_customer_name), 'waiting')
  returning * into v_ticket;

  return v_ticket;
end;
$$;

revoke all on function public.create_atomic_ticket(uuid, text) from public;
grant execute on function public.create_atomic_ticket(uuid, text) to anon, authenticated;

-- Bucket público: lectura abierta; cada usuario solo escribe en su carpeta (auth.uid()).
insert into storage.buckets (id, name, public)
values ('brand-logos', 'brand-logos', true)
on conflict (id) do update set public = excluded.public;

drop policy if exists "Anyone can read brand logos" on storage.objects;
create policy "Anyone can read brand logos" on storage.objects
  for select to public using (bucket_id = 'brand-logos');

drop policy if exists "Users can upload their brand logos" on storage.objects;
create policy "Users can upload their brand logos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'brand-logos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "Users can update their brand logos" on storage.objects;
create policy "Users can update their brand logos" on storage.objects
  for update to authenticated
  using (bucket_id = 'brand-logos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'brand-logos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Añade ambas tablas a Realtime solo si aún no pertenecen a la publicación.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'queues'
  ) then
    alter publication supabase_realtime add table public.queues;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tickets'
  ) then
    alter publication supabase_realtime add table public.tickets;
  end if;
end;
$$;
