-- 在 Supabase 專案的 SQL Editor 執行整份 SQL
create table if not exists public.draws (
  id bigint generated always as identity primary key,
  name text not null,
  name_key text generated always as (lower(btrim(name))) stored,
  color text not null check (color in ('紅','橙','黃','綠','藍','紫','咖啡','粉紅')),
  created_at timestamptz not null default now()
);

create unique index if not exists draws_name_key_unique on public.draws(name_key);

alter table public.draws enable row level security;

-- 所有人可讀取抽籤結果；不開放直接新增、修改或刪除
drop policy if exists "Anyone can read draws" on public.draws;
create policy "Anyone can read draws"
on public.draws for select
to anon, authenticated
using (true);

grant select on public.draws to anon, authenticated;

create or replace function public.draw_color(p_name text)
returns public.draws
language plpgsql
security definer
set search_path = public
as $$
declare
  cleaned_name text;
  chosen_color text;
  new_draw public.draws;
  colors text[] := array['紅','橙','黃','綠','藍','紫','咖啡','粉紅'];
begin
  cleaned_name := btrim(coalesce(p_name, ''));

  if char_length(cleaned_name) < 1 or char_length(cleaned_name) > 24 then
    raise exception '名字長度需為 1 到 24 個字';
  end if;


  chosen_color := colors[1 + floor(random() * array_length(colors, 1))::int];

  insert into public.draws(name, color)
  values (cleaned_name, chosen_color)
  returning * into new_draw;

  return new_draw;
exception
  when unique_violation then
    raise exception '這個名字已經抽過了，請確認名字是否輸入正確';
end;
$$;

revoke all on function public.draw_color(text) from public;
grant execute on function public.draw_color(text) to anon, authenticated;

-- 開啟 Realtime：若 draws 已在 publication 中，請忽略重複加入錯誤
do $$
begin
  alter publication supabase_realtime add table public.draws;
exception
  when duplicate_object then null;
  when undefined_object then
    raise notice '請在 Database > Publications 將 draws 加入 supabase_realtime';
end $$;