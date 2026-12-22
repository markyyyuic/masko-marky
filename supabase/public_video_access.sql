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
