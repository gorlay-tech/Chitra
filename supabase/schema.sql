-- Chitra production schema
-- Apply in the Supabase SQL editor or via psql.
-- Tables are created with explicit GRANTs so the Data API can see them on projects
-- that no longer auto-expose new public tables.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (select 1 from pg_type where typname = 'platform_preset') then
    create type public.platform_preset as enum (
      'tiktok_9_16',
      'youtube_16_9',
      'instagram_4_5',
      'product_ad'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'job_status') then
    create type public.job_status as enum (
      'queued',
      'processing',
      'completed',
      'failed'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'generation_kind') then
    create type public.generation_kind as enum (
      'video',
      'sfx',
      'voiceover',
      'captions',
      'lora',
      'render'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'visual_dna_type') then
    create type public.visual_dna_type as enum ('character', 'location', 'product');
  end if;

  if not exists (select 1 from pg_type where typname = 'scene_resolution') then
    create type public.scene_resolution as enum ('480p', '1080p');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  avatar_url text,
  credit_balance numeric(12, 2) not null default 0 check (credit_balance >= 0),
  stripe_customer_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  idea text not null default '',
  platform_preset public.platform_preset not null default 'tiktok_9_16',
  product_image_url text,
  lora_id uuid,
  video_model text not null default 'wan-2.2-14b',
  tts_model text not null default 'kokoro',
  default_resolution public.scene_resolution not null default '480p',
  status public.job_status not null default 'queued',
  export_url text,
  export_status public.job_status,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trained_loras (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  trigger_word text not null,
  safetensors_url text,
  dataset_zip_url text,
  status public.job_status not null default 'queued',
  provider_job_id text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.projects
  drop constraint if exists projects_lora_id_fkey;

alter table public.projects
  add constraint projects_lora_id_fkey
  foreign key (lora_id) references public.trained_loras (id) on delete set null;

create table if not exists public.scenes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  scene_index integer not null check (scene_index >= 0),
  title text not null default '',
  prompt text not null,
  camera_motion text not null default 'static',
  duration_sec numeric(6, 2) not null default 5 check (duration_sec > 0),
  trim_start_sec numeric(6, 2) not null default 0 check (trim_start_sec >= 0),
  trim_end_sec numeric(6, 2),
  voiceover_script text not null default '',
  sfx_cue text not null default '',
  video_url text,
  audio_url text,
  voiceover_url text,
  caption_words jsonb not null default '[]'::jsonb,
  video_model text not null default 'wan-2.2-14b',
  status public.job_status not null default 'queued',
  video_status public.job_status not null default 'queued',
  sfx_status public.job_status not null default 'queued',
  voiceover_status public.job_status not null default 'queued',
  caption_status public.job_status not null default 'queued',
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  character_ids uuid[] not null default '{}'::uuid[],
  location_id uuid,
  resolution public.scene_resolution not null default '480p',
  draft_video_url text,
  unique (project_id, scene_index)
);

create table if not exists public.visual_dna_assets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  type public.visual_dna_type not null,
  reference_image_url text,
  visual_prompt_anchors text not null default '',
  voice_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.scenes
  drop constraint if exists scenes_location_id_fkey;

alter table public.scenes
  add constraint scenes_location_id_fkey
  foreign key (location_id) references public.visual_dna_assets (id) on delete set null;

create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount numeric(12, 2) not null,
  balance_after numeric(12, 2) not null check (balance_after >= 0),
  description text not null,
  stripe_event_id text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.generation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  scene_id uuid references public.scenes (id) on delete cascade,
  lora_id uuid references public.trained_loras (id) on delete cascade,
  kind public.generation_kind not null,
  provider text not null,
  model_id text not null,
  provider_job_id text not null,
  status public.job_status not null default 'queued',
  result_url text,
  error_message text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_job_id)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index if not exists profiles_stripe_customer_id_idx
  on public.profiles (stripe_customer_id);

create index if not exists projects_user_id_idx
  on public.projects (user_id);

create index if not exists projects_lora_id_idx
  on public.projects (lora_id);

create index if not exists trained_loras_user_id_idx
  on public.trained_loras (user_id);

create index if not exists scenes_project_id_idx
  on public.scenes (project_id);

create index if not exists scenes_user_id_idx
  on public.scenes (user_id);

create index if not exists scenes_location_id_idx
  on public.scenes (location_id);

create index if not exists visual_dna_assets_user_id_idx
  on public.visual_dna_assets (user_id);

create index if not exists visual_dna_assets_project_id_idx
  on public.visual_dna_assets (project_id);

create index if not exists credit_transactions_user_id_idx
  on public.credit_transactions (user_id, created_at desc);

create index if not exists generation_jobs_user_id_idx
  on public.generation_jobs (user_id);

create index if not exists generation_jobs_scene_id_idx
  on public.generation_jobs (scene_id);

create index if not exists generation_jobs_project_id_idx
  on public.generation_jobs (project_id);

create index if not exists generation_jobs_lora_id_idx
  on public.generation_jobs (lora_id);

create index if not exists generation_jobs_status_idx
  on public.generation_jobs (status);

-- ---------------------------------------------------------------------------
-- Updated-at trigger
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

drop trigger if exists scenes_set_updated_at on public.scenes;
create trigger scenes_set_updated_at
before update on public.scenes
for each row execute function public.set_updated_at();

drop trigger if exists trained_loras_set_updated_at on public.trained_loras;
create trigger trained_loras_set_updated_at
before update on public.trained_loras
for each row execute function public.set_updated_at();

drop trigger if exists generation_jobs_set_updated_at on public.generation_jobs;
create trigger generation_jobs_set_updated_at
before update on public.generation_jobs
for each row execute function public.set_updated_at();

drop trigger if exists visual_dna_assets_set_updated_at on public.visual_dna_assets;
create trigger visual_dna_assets_set_updated_at
before update on public.visual_dna_assets
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profile bootstrap
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, credit_balance)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url',
    0
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Credit RPCs
-- deduct_credits is atomic and refuses to create a negative balance.
-- Only the service role may execute these functions.
-- ---------------------------------------------------------------------------

create or replace function public.deduct_credits(
  user_uuid uuid,
  amount numeric,
  description text
)
returns numeric
language plpgsql
security invoker
set search_path = ''
as $$
declare
  remaining numeric(12, 2);
begin
  if user_uuid is null then
    raise exception 'user_uuid is required';
  end if;

  if amount is null or amount <= 0 then
    raise exception 'amount must be greater than zero';
  end if;

  if description is null or length(trim(description)) = 0 then
    raise exception 'description is required';
  end if;

  update public.profiles
  set credit_balance = credit_balance - amount
  where id = user_uuid
    and credit_balance >= amount
  returning credit_balance into remaining;

  if remaining is null then
    raise exception 'insufficient credits';
  end if;

  insert into public.credit_transactions (
    user_id,
    amount,
    balance_after,
    description
  ) values (
    user_uuid,
    -amount,
    remaining,
    description
  );

  return remaining;
end;
$$;

create or replace function public.add_credits(
  user_uuid uuid,
  amount numeric,
  description text,
  stripe_event_id text default null
)
returns numeric
language plpgsql
security invoker
set search_path = ''
as $$
declare
  remaining numeric(12, 2);
  existing uuid;
begin
  if user_uuid is null then
    raise exception 'user_uuid is required';
  end if;

  if amount is null or amount <= 0 then
    raise exception 'amount must be greater than zero';
  end if;

  if description is null or length(trim(description)) = 0 then
    raise exception 'description is required';
  end if;

  if stripe_event_id is not null then
    select id into existing
    from public.credit_transactions
    where credit_transactions.stripe_event_id = add_credits.stripe_event_id;

    if existing is not null then
      select credit_balance into remaining
      from public.profiles
      where id = user_uuid;
      return remaining;
    end if;
  end if;

  update public.profiles
  set credit_balance = credit_balance + amount
  where id = user_uuid
  returning credit_balance into remaining;

  if remaining is null then
    raise exception 'profile not found';
  end if;

  insert into public.credit_transactions (
    user_id,
    amount,
    balance_after,
    description,
    stripe_event_id
  ) values (
    user_uuid,
    amount,
    remaining,
    description,
    stripe_event_id
  );

  return remaining;
end;
$$;

revoke all on function public.deduct_credits(uuid, numeric, text) from public, anon, authenticated;
revoke all on function public.add_credits(uuid, numeric, text, text) from public, anon, authenticated;
grant execute on function public.deduct_credits(uuid, numeric, text) to service_role;
grant execute on function public.add_credits(uuid, numeric, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Privileges and RLS
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated, service_role;

grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.projects to authenticated;
grant select, insert, update, delete on public.scenes to authenticated;
grant select, insert, update, delete on public.trained_loras to authenticated;
grant select on public.credit_transactions to authenticated;
grant select on public.generation_jobs to authenticated;
grant select, insert, update, delete on public.visual_dna_assets to authenticated;

grant select, insert, update, delete on public.profiles to service_role;
grant select, insert, update, delete on public.projects to service_role;
grant select, insert, update, delete on public.scenes to service_role;
grant select, insert, update, delete on public.trained_loras to service_role;
grant select, insert, update, delete on public.credit_transactions to service_role;
grant select, insert, update, delete on public.generation_jobs to service_role;
grant select, insert, update, delete on public.visual_dna_assets to service_role;

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.scenes enable row level security;
alter table public.trained_loras enable row level security;
alter table public.credit_transactions enable row level security;
alter table public.generation_jobs enable row level security;
alter table public.visual_dna_assets enable row level security;

alter table public.profiles force row level security;
alter table public.projects force row level security;
alter table public.scenes force row level security;
alter table public.trained_loras force row level security;
alter table public.credit_transactions force row level security;
alter table public.generation_jobs force row level security;
alter table public.visual_dna_assets force row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own
on public.profiles
for select
to authenticated
using ((select auth.uid()) = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
on public.profiles
for update
to authenticated
using ((select auth.uid()) = id)
with check (
  (select auth.uid()) = id
  and credit_balance = (select p.credit_balance from public.profiles p where p.id = (select auth.uid()))
);

drop policy if exists projects_select_own on public.projects;
create policy projects_select_own
on public.projects
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists projects_insert_own on public.projects;
create policy projects_insert_own
on public.projects
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists projects_update_own on public.projects;
create policy projects_update_own
on public.projects
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists projects_delete_own on public.projects;
create policy projects_delete_own
on public.projects
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists scenes_select_own on public.scenes;
create policy scenes_select_own
on public.scenes
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists scenes_insert_own on public.scenes;
create policy scenes_insert_own
on public.scenes
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists scenes_update_own on public.scenes;
create policy scenes_update_own
on public.scenes
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists scenes_delete_own on public.scenes;
create policy scenes_delete_own
on public.scenes
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists trained_loras_select_own on public.trained_loras;
create policy trained_loras_select_own
on public.trained_loras
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists trained_loras_insert_own on public.trained_loras;
create policy trained_loras_insert_own
on public.trained_loras
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists trained_loras_update_own on public.trained_loras;
create policy trained_loras_update_own
on public.trained_loras
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists trained_loras_delete_own on public.trained_loras;
create policy trained_loras_delete_own
on public.trained_loras
for delete
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists credit_transactions_select_own on public.credit_transactions;
create policy credit_transactions_select_own
on public.credit_transactions
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists generation_jobs_select_own on public.generation_jobs;
create policy generation_jobs_select_own
on public.generation_jobs
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists visual_dna_assets_select_own on public.visual_dna_assets;
create policy visual_dna_assets_select_own
on public.visual_dna_assets
for select
to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists visual_dna_assets_insert_own on public.visual_dna_assets;
create policy visual_dna_assets_insert_own
on public.visual_dna_assets
for insert
to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists visual_dna_assets_update_own on public.visual_dna_assets;
create policy visual_dna_assets_update_own
on public.visual_dna_assets
for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

drop policy if exists visual_dna_assets_delete_own on public.visual_dna_assets;
create policy visual_dna_assets_delete_own
on public.visual_dna_assets
for delete
to authenticated
using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Storage buckets and object policies
-- Files live under {user_id}/...
-- Upsert needs INSERT + SELECT + UPDATE.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('uploads', 'uploads', false, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'audio/wav', 'audio/mpeg', 'application/zip']),
  ('generated-clips', 'generated-clips', false, 209715200, array['video/mp4', 'audio/wav', 'audio/mpeg', 'application/json']),
  ('final-renders', 'final-renders', false, 524288000, array['video/mp4']),
  ('loras', 'loras', false, 524288000, array['application/zip', 'application/octet-stream', 'application/json'])
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists uploads_insert_own on storage.objects;
create policy uploads_insert_own
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'uploads'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists uploads_select_own on storage.objects;
create policy uploads_select_own
on storage.objects
for select
to authenticated
using (
  bucket_id = 'uploads'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists uploads_update_own on storage.objects;
create policy uploads_update_own
on storage.objects
for update
to authenticated
using (
  bucket_id = 'uploads'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'uploads'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists uploads_delete_own on storage.objects;
create policy uploads_delete_own
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'uploads'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists loras_insert_own on storage.objects;
create policy loras_insert_own
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'loras'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists loras_select_own on storage.objects;
create policy loras_select_own
on storage.objects
for select
to authenticated
using (
  bucket_id = 'loras'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists loras_update_own on storage.objects;
create policy loras_update_own
on storage.objects
for update
to authenticated
using (
  bucket_id = 'loras'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'loras'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists generated_clips_select_own on storage.objects;
create policy generated_clips_select_own
on storage.objects
for select
to authenticated
using (
  bucket_id = 'generated-clips'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists final_renders_select_own on storage.objects;
create policy final_renders_select_own
on storage.objects
for select
to authenticated
using (
  bucket_id = 'final-renders'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- ---------------------------------------------------------------------------
-- Realtime
-- ---------------------------------------------------------------------------

do $$
begin
  begin
    alter publication supabase_realtime add table public.scenes;
  exception
    when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.projects;
  exception
    when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.generation_jobs;
  exception
    when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.trained_loras;
  exception
    when duplicate_object then null;
  end;

  begin
    alter publication supabase_realtime add table public.visual_dna_assets;
  exception
    when duplicate_object then null;
  end;
end $$;
