create table public.vault_aerive_reservations (
  id uuid primary key default gen_random_uuid(),
  request_id text not null unique check (length(request_id) between 1 and 128),
  cabin text not null check (cabin in ('economy','premium','suite','loft')),
  seat text not null unique,
  price integer not null check (price > 0),
  created_at timestamptz not null default now()
);

create table public.vault_aerive_inquiries (
  id uuid primary key,
  details jsonb not null check (jsonb_typeof(details) = 'object'),
  created_at timestamptz not null default now()
);

alter table public.vault_aerive_reservations enable row level security;
alter table public.vault_aerive_inquiries enable row level security;
revoke all on public.vault_aerive_reservations, public.vault_aerive_inquiries from public, anon, authenticated, service_role;
grant select, insert on public.vault_aerive_reservations to service_role;
grant insert on public.vault_aerive_inquiries to service_role;
