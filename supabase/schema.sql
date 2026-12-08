-- ============================================================
-- Intercambio navideño · esquema de Supabase
-- Pégalo completo en Supabase > SQL Editor > New query > Run.
-- ANTES de correrlo, cambia 'CAMBIA-ESTA-CLAVE' por tu clave de organizador.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- tablas ----------
create table if not exists settings (
  id int primary key default 1 check (id = 1),
  name text not null default 'Intercambio navideño 2026',
  event_date date default '2026-12-24',
  budget text default '500',
  expected int,
  closed boolean not null default false,
  admin_key text not null
);

create table if not exists people (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 30),
  token uuid not null unique default gen_random_uuid(),
  drawn boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists people_name_uq on people (lower(btrim(name)));

create table if not exists wishes (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references people(id) on delete cascade,
  type text not null check (type in ('link','foto','idea')),
  title text not null check (char_length(title) between 1 and 90),
  url text not null default '' check (url = '' or url ~ '^https://'),
  img text check (img is null or (img ~ '^data:image/(jpeg|png|webp|gif);base64,' and char_length(img) <= 200000)),
  note text not null default '' check (char_length(note) <= 240),
  price text not null default '' check (char_length(price) <= 20),
  created_at timestamptz not null default now()
);
create index if not exists wishes_person_idx on wishes (person_id, created_at);

create table if not exists assignments (
  giver_id uuid primary key references people(id) on delete cascade,
  receiver_id uuid not null unique references people(id) on delete cascade,
  check (giver_id <> receiver_id)
);

create table if not exists bought (
  giver_id uuid not null references people(id) on delete cascade,
  wish_id uuid not null references wishes(id) on delete cascade,
  primary key (giver_id, wish_id)
);

insert into settings (id, admin_key) values (1, 'CAMBIA-ESTA-CLAVE')
on conflict (id) do nothing;

-- ---------- seguridad ----------
-- Nadie (anon) toca las tablas directamente: solo pasa por las funciones de abajo.
alter table settings enable row level security;
alter table people enable row level security;
alter table wishes enable row level security;
alter table assignments enable row level security;
alter table bought enable row level security;
revoke all on settings, people, wishes, assignments, bought from anon, authenticated;

-- ---------- ayudas internas (no expuestas) ----------
create or replace function is_closed() returns boolean
language sql security definer set search_path = public as $$
  select s.closed or (coalesce(s.expected,0) >= 3 and (select count(*) from people) >= s.expected)
  from settings s where s.id = 1
$$;

create or replace function person_by_token(p_token uuid) returns people
language plpgsql security definer set search_path = public as $$
declare me people;
begin
  select * into me from people where token = p_token;
  if me.id is null then raise exception 'Tu sesión no es válida. Vuelve a abrir tu link personal.'; end if;
  return me;
end $$;

create or replace function check_admin(p_admin text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from settings where id = 1 and admin_key = p_admin) then
    raise exception 'Clave de organizador incorrecta';
  end if;
end $$;

revoke all on function is_closed(), person_by_token(uuid), check_admin(text) from public, anon, authenticated;

-- ---------- API pública ----------
create or replace function get_state(p_token uuid default null, p_admin text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s settings; me people; a assignments; res jsonb; adm boolean := false;
begin
  select * into s from settings where id = 1;
  if p_admin is not null and p_admin = s.admin_key then adm := true; end if;
  if p_token is not null then select * into me from people where token = p_token; end if;

  res := jsonb_build_object(
    'meta', jsonb_build_object('name', s.name, 'date', s.event_date, 'budget', s.budget,
                               'expected', s.expected, 'closed', is_closed(), 'forced_closed', s.closed),
    'is_admin', adm,
    'people', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'drawn', drawn) order by created_at)
                        from people), '[]'::jsonb));

  if me.id is not null then
    res := res || jsonb_build_object(
      'me', jsonb_build_object('id', me.id, 'name', me.name),
      'mine', coalesce((select jsonb_agg(to_jsonb(w) - 'person_id' - 'created_at' order by w.created_at)
                        from wishes w where w.person_id = me.id), '[]'::jsonb));
    select * into a from assignments where giver_id = me.id;
    if a.giver_id is not null then
      res := res || jsonb_build_object(
        'assign', jsonb_build_object('to_id', a.receiver_id),
        'recv', coalesce((select jsonb_agg(to_jsonb(w) - 'person_id' - 'created_at'
                                  || jsonb_build_object('bought', exists(select 1 from bought b where b.giver_id = me.id and b.wish_id = w.id))
                                  order by w.created_at)
                          from wishes w where w.person_id = a.receiver_id), '[]'::jsonb));
    end if;
  end if;
  return res;
end $$;

create or replace function register(p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n text := btrim(coalesce(p_name, '')); p people;
begin
  if char_length(n) < 1 or char_length(n) > 30 then raise exception 'Escribe un nombre (máximo 30 letras)'; end if;
  if is_closed() then raise exception 'El registro ya cerró'; end if;
  begin
    insert into people (name) values (n) returning * into p;
  exception when unique_violation then
    raise exception 'Ese nombre ya está registrado';
  end;
  return jsonb_build_object('token', p.token, 'id', p.id);
end $$;

create or replace function leave_me(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me people := person_by_token(p_token);
begin
  if is_closed() then raise exception 'El registro ya cerró'; end if;
  delete from people where id = me.id;
end $$;

create or replace function add_wish(p_token uuid, p_type text, p_title text, p_url text,
                                    p_img text, p_note text, p_price text) returns void
language plpgsql security definer set search_path = public as $$
declare me people := person_by_token(p_token);
begin
  if (select count(*) from wishes where person_id = me.id) >= 50 then
    raise exception 'Tu lista ya tiene 50 ideas, que es el máximo';
  end if;
  insert into wishes (person_id, type, title, url, img, note, price)
  values (me.id, p_type, btrim(p_title), coalesce(btrim(p_url), ''), nullif(p_img, ''),
          coalesce(btrim(p_note), ''), coalesce(btrim(p_price), ''));
end $$;

create or replace function delete_wish(p_token uuid, p_wish uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me people := person_by_token(p_token);
begin
  delete from wishes where id = p_wish and person_id = me.id;
end $$;

create or replace function set_bought(p_token uuid, p_wish uuid, p_value boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me people := person_by_token(p_token);
begin
  if p_value then
    insert into bought (giver_id, wish_id)
    select me.id, w.id from wishes w
    join assignments a on a.receiver_id = w.person_id and a.giver_id = me.id
    where w.id = p_wish
    on conflict do nothing;
  else
    delete from bought where giver_id = me.id and wish_id = p_wish;
  end if;
end $$;

-- Sorteo "de sombrero": cada quien saca su papelito; nadie más ve el resultado.
create or replace function draw_mine(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare me people := person_by_token(p_token);
        rem uuid[]; g_cnt int; g_one uuid; cand uuid; v_to uuid;
begin
  if not is_closed() then raise exception 'Todavía faltan personas por registrarse'; end if;
  perform pg_advisory_xact_lock(7001);
  if exists (select 1 from assignments where giver_id = me.id) then return; end if;

  select array_agg(id) into rem from people where id not in (select receiver_id from assignments);
  select count(*), min(id::text)::uuid into g_cnt, g_one from people where not drawn and id <> me.id;

  for cand in select u from unnest(rem) as u order by random() loop
    continue when cand = me.id;
    -- evita que el último en sacar se quede solo con su propio nombre
    if g_cnt = 1 and array_length(rem, 1) = 2
       and g_one = (select u from unnest(rem) as u where u <> cand) then
      continue;
    end if;
    v_to := cand; exit;
  end loop;

  if v_to is null then raise exception 'No hay opciones disponibles. Avisa al organizador.'; end if;
  insert into assignments (giver_id, receiver_id) values (me.id, v_to);
  update people set drawn = true where id = me.id;
end $$;

-- ---------- API del organizador (requiere la clave) ----------
create or replace function admin_save_settings(p_admin text, p_name text, p_date date, p_budget text,
                                               p_expected int, p_closed boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform check_admin(p_admin);
  if exists (select 1 from people where drawn) then
    update settings set name = p_name, event_date = p_date, budget = p_budget where id = 1;
  else
    update settings set name = p_name, event_date = p_date, budget = p_budget,
                        expected = p_expected, closed = coalesce(p_closed, false) where id = 1;
  end if;
end $$;

create or replace function admin_remove_person(p_admin text, p_person uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform check_admin(p_admin);
  if exists (select 1 from people where drawn) then
    raise exception 'El sorteo ya empezó. Reinícialo primero para quitar a alguien.';
  end if;
  delete from people where id = p_person;
end $$;

create or replace function admin_reset_draw(p_admin text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform check_admin(p_admin);
  delete from bought where true;
  delete from assignments where true;
  update people set drawn = false where true;
end $$;

grant execute on function
  get_state(uuid, text), register(text), leave_me(uuid),
  add_wish(uuid, text, text, text, text, text, text), delete_wish(uuid, uuid),
  set_bought(uuid, uuid, boolean), draw_mine(uuid),
  admin_save_settings(text, text, date, text, int, boolean),
  admin_remove_person(text, uuid), admin_reset_draw(text)
to anon;
