create table public.words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  heard text not null check (heard ~ '^[ء-ۓ]{2,40}$'),
  english text not null check (english ~ '^[A-Za-z0-9][A-Za-z0-9 .&-]{0,39}$'),
  created_at timestamptz not null default now(),
  unique (user_id, heard)
);
comment on table public.words is 'Each user''s own English spellings. Never store recordings or transcripts here.';

alter table public.words enable row level security;
revoke all on public.words from anon, authenticated;
grant select, delete on public.words to authenticated;
grant insert (heard, english), update (heard, english) on public.words to authenticated;

create policy "Read own words" on public.words for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add own words" on public.words for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change own words" on public.words for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own words" on public.words for delete to authenticated using ((select auth.uid()) = user_id);
