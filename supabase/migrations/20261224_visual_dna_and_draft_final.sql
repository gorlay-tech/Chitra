-- Visual DNA bible and 480p draft / 1080p final scene fields.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'visual_dna_type') then
    create type public.visual_dna_type as enum ('character', 'location', 'product');
  end if;
  if not exists (select 1 from pg_type where typname = 'scene_resolution') then
    create type public.scene_resolution as enum ('480p', '1080p');
  end if;
end $$;

alter table public.projects
  add column if not exists default_resolution public.scene_resolution not null default '480p';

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
  add column if not exists character_ids uuid[] not null default '{}'::uuid[],
  add column if not exists location_id uuid,
  add column if not exists resolution public.scene_resolution not null default '480p',
  add column if not exists draft_video_url text;

alter table public.scenes
  drop constraint if exists scenes_location_id_fkey;

alter table public.scenes
  add constraint scenes_location_id_fkey
  foreign key (location_id) references public.visual_dna_assets (id) on delete set null;

create index if not exists visual_dna_assets_user_id_idx
  on public.visual_dna_assets (user_id);

create index if not exists visual_dna_assets_project_id_idx
  on public.visual_dna_assets (project_id);

create index if not exists scenes_location_id_idx
  on public.scenes (location_id);

drop trigger if exists visual_dna_assets_set_updated_at on public.visual_dna_assets;
create trigger visual_dna_assets_set_updated_at
before update on public.visual_dna_assets
for each row execute function public.set_updated_at();

grant select, insert, update, delete on public.visual_dna_assets to authenticated;
grant select, insert, update, delete on public.visual_dna_assets to service_role;

alter table public.visual_dna_assets enable row level security;
alter table public.visual_dna_assets force row level security;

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

do $$
begin
  begin
    alter publication supabase_realtime add table public.visual_dna_assets;
  exception
    when duplicate_object then null;
  end;
end $$;
