update storage.buckets
set public = true
where id = 'carol-media';

grant select on table public.roulette_videos to anon, authenticated;

drop policy if exists "Public can read roulette videos"
on public.roulette_videos;

create policy "Public can read roulette videos"
on public.roulette_videos
for select
to anon, authenticated
using (true);

create table if not exists public.roulette_songs (
  id text primary key,
  title text not null,
  enabled boolean not null default true,
  color text not null,
  emoji text not null,
  sort_order integer not null default 0
);

alter table public.roulette_songs enable row level security;

grant select on table public.roulette_songs to anon, authenticated;
grant insert, update, delete on table public.roulette_songs to authenticated;

drop policy if exists "Public can read roulette songs"
on public.roulette_songs;

create policy "Public can read roulette songs"
on public.roulette_songs
for select
to anon, authenticated
using (true);

drop policy if exists "Authenticated users can manage roulette songs"
on public.roulette_songs;

create policy "Authenticated users can manage roulette songs"
on public.roulette_songs
for all
to authenticated
using (true)
with check (true);
