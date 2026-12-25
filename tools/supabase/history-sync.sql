-- 범이의 역사 탐험대 — 로그인과 학습 기록 동기화 (Supabase / PostgreSQL)
--
-- * 같은 프로젝트의 다른 앱과 섞이지 않게, 표는 모두 비공개 스키마 history_private에 두고
--   Supabase 회원 목록(auth.users)은 쓰지 않아요.
-- * 브라우저는 표를 직접 볼 수 없고, 아래 public.history_* 함수만 부를 수 있어요.
-- * 비밀번호는 bcrypt로, 로그인 표(token)와 가족 가입 코드는 해시로만 저장해요.
-- * 가족 가입 코드는 저장소에 적지 않아요. 바꾸는 방법은 README를 보세요.

create schema if not exists history_private;
revoke all on schema history_private from public, anon, authenticated;

create table history_private.config (
  one boolean primary key default true check (one),
  code_hash text,
  max_accounts int not null default 30
);
insert into history_private.config default values;

create table history_private.accounts (
  id uuid primary key default gen_random_uuid(),
  login text not null unique check (login ~ '^[a-z0-9_]{3,20}$'),
  pw_hash text not null,
  data jsonb not null default '[]'::jsonb,
  rev bigint not null default 0,
  ops text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table history_private.sessions (
  token_hash text primary key,
  account_id uuid not null references history_private.accounts(id) on delete cascade,
  expires_at timestamptz not null
);
create index sessions_account_idx on history_private.sessions(account_id);

-- 틀린 횟수 세기 (비밀번호·가입 코드 마구 넣어 보기 막기)
create table history_private.attempts (
  key text primary key,
  n int not null,
  since timestamptz not null
);

alter table history_private.config enable row level security;
alter table history_private.accounts enable row level security;
alter table history_private.sessions enable row level security;
alter table history_private.attempts enable row level security;
revoke all on all tables in schema history_private from public, anon, authenticated;

create function history_private.sha(t text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(t, 'UTF8')), 'hex')
$$;

-- 시도 한 번을 세고, 정한 횟수를 넘었으면 false
create function history_private.try_once(k text, lim int, win interval) returns boolean
language plpgsql set search_path = '' as $$
declare c int;
begin
  insert into history_private.attempts as a (key, n, since) values (k, 1, now())
  on conflict (key) do update set
    n = case when a.since < now() - win then 1 else a.n + 1 end,
    since = case when a.since < now() - win then now() else a.since end
  returning a.n into c;
  return c <= lim;
end $$;

create function history_private.new_session(acc uuid) returns text
language plpgsql set search_path = '' as $$
declare t text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  delete from history_private.sessions where expires_at < now();
  insert into history_private.sessions values (history_private.sha(t), acc, now() + interval '180 days');
  return t;
end $$;

create function history_private.account_of(t text) returns uuid
language plpgsql set search_path = '' as $$
declare acc uuid;
begin
  update history_private.sessions set expires_at = now() + interval '180 days'
  where token_hash = history_private.sha(coalesce(t, '')) and expires_at > now()
  returning account_id into acc;
  return acc;
end $$;

create function history_private.pw_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(char_length(p) >= 8 and octet_length(p) <= 72, false)
$$;

-- 가입: 가족 가입 코드가 맞아야 해요
create function public.history_signup(p_code text, p_login text, p_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare cfg history_private.config; l text := lower(btrim(coalesce(p_login, ''))); acc uuid;
begin
  if l !~ '^[a-z0-9_]{3,20}$' then return jsonb_build_object('ok', false, 'error', 'login_format'); end if;
  if not history_private.pw_ok(p_password) then return jsonb_build_object('ok', false, 'error', 'password_format'); end if;
  if not history_private.try_once('signup', 30, interval '1 hour') then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  select * into cfg from history_private.config;
  if cfg.code_hash is null
     or history_private.sha(upper(regexp_replace(left(coalesce(p_code, ''), 100), '[^A-Za-z0-9]', '', 'g'))) <> cfg.code_hash then
    return jsonb_build_object('ok', false, 'error', 'code');
  end if;
  if (select count(*) from history_private.accounts) >= cfg.max_accounts then return jsonb_build_object('ok', false, 'error', 'full'); end if;
  insert into history_private.accounts (login, pw_hash)
  values (l, extensions.crypt(p_password, extensions.gen_salt('bf', 10)))
  on conflict (login) do nothing returning id into acc;
  if acc is null then return jsonb_build_object('ok', false, 'error', 'taken'); end if;
  return jsonb_build_object('ok', true, 'login', l, 'token', history_private.new_session(acc));
end $$;

create function public.history_login(p_login text, p_password text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a history_private.accounts; l text := lower(btrim(coalesce(p_login, ''))); k text;
begin
  select * into a from history_private.accounts where login = l;
  if a.id is null or not history_private.pw_ok(p_password) then
    -- 아이디가 있는지 없는지 걸리는 시간으로 알 수 없게 같은 계산을 해요
    perform extensions.crypt('x', extensions.gen_salt('bf', 10));
    return jsonb_build_object('ok', false, 'error', 'login');
  end if;
  k := 'login:' || a.id;
  if not history_private.try_once(k, 10, interval '15 minutes') then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  if extensions.crypt(p_password, a.pw_hash) <> a.pw_hash then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  delete from history_private.attempts where key = k;
  return jsonb_build_object('ok', true, 'login', a.login, 'token', history_private.new_session(a.id));
end $$;

create function public.history_logout(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from history_private.sessions where token_hash = history_private.sha(coalesce(p_token, ''));
  return jsonb_build_object('ok', true);
end $$;

-- 가지고 있는 판(rev)과 같으면 자료는 빼고 답해요
create function public.history_load(p_token text, p_rev bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare acc uuid := history_private.account_of(p_token); a history_private.accounts;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  select * into a from history_private.accounts where id = acc;
  return jsonb_build_object('ok', true, 'rev', a.rev) ||
    case when a.rev is distinct from p_rev then jsonb_build_object('data', a.data) else '{}'::jsonb end;
end $$;

-- 저장. 다른 기기가 먼저 저장했으면(rev가 다르면) 저장하지 않고 서버 자료를 돌려줘요.
-- p_op: 저장 한 번마다 다른 값. 답을 못 받아 같은 저장을 다시 보내도 두 번 반영되지 않아요.
create function public.history_save(p_token text, p_rev bigint, p_op text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare acc uuid := history_private.account_of(p_token); a history_private.accounts;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if p_op is null or length(p_op) not between 8 and 64 or p_data is null or jsonb_typeof(p_data) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'bad');
  end if;
  if octet_length(p_data::text) > 2000000 then return jsonb_build_object('ok', false, 'error', 'too_big'); end if;
  select * into a from history_private.accounts where id = acc for update;
  if p_op = any(a.ops) then return jsonb_build_object('ok', true, 'applied', true, 'rev', a.rev, 'data', a.data); end if;
  if a.rev is distinct from p_rev then return jsonb_build_object('ok', true, 'applied', false, 'rev', a.rev, 'data', a.data); end if;
  update history_private.accounts set data = p_data, rev = a.rev + 1, updated_at = now(),
    ops = (array_prepend(p_op, a.ops))[1:100]
  where id = acc;
  return jsonb_build_object('ok', true, 'applied', true, 'rev', a.rev + 1);
end $$;

-- 비밀번호를 바꾸면 다른 기기에서는 모두 로그아웃돼요
create function public.history_password(p_token text, p_old text, p_new text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare acc uuid := history_private.account_of(p_token); h text;
begin
  if acc is null then return jsonb_build_object('ok', false, 'error', 'session'); end if;
  if not history_private.pw_ok(p_new) then return jsonb_build_object('ok', false, 'error', 'password_format'); end if;
  if not history_private.try_once('login:' || acc, 10, interval '15 minutes') then return jsonb_build_object('ok', false, 'error', 'too_many'); end if;
  select pw_hash into h from history_private.accounts where id = acc;
  if not history_private.pw_ok(p_old) or extensions.crypt(p_old, h) <> h then return jsonb_build_object('ok', false, 'error', 'login'); end if;
  update history_private.accounts set pw_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)) where id = acc;
  delete from history_private.attempts where key = 'login:' || acc;
  delete from history_private.sessions where account_id = acc and token_hash <> history_private.sha(p_token);
  return jsonb_build_object('ok', true);
end $$;

-- 관리용 (SQL 편집기에서만 쓸 수 있어요)
create function history_private.set_code(c text) returns void
language sql set search_path = '' as $$
  update history_private.config set code_hash = history_private.sha(upper(regexp_replace(c, '[^A-Za-z0-9]', '', 'g')))
$$;
create function history_private.reset_password(l text, p text) returns text
language plpgsql set search_path = '' as $$
declare acc uuid;
begin
  if not history_private.pw_ok(p) then return '비밀번호는 8자 이상이어야 해요'; end if;
  update history_private.accounts set pw_hash = extensions.crypt(p, extensions.gen_salt('bf', 10)) where login = lower(l) returning id into acc;
  if acc is null then return '없는 아이디예요'; end if;
  delete from history_private.sessions where account_id = acc;
  delete from history_private.attempts where key = 'login:' || acc;
  return '바꿨어요';
end $$;

revoke all on all functions in schema history_private from public, anon, authenticated;
revoke all on function public.history_signup(text, text, text), public.history_login(text, text), public.history_logout(text),
  public.history_load(text, bigint), public.history_save(text, bigint, text, jsonb), public.history_password(text, text, text)
  from public, authenticated;
grant execute on function public.history_signup(text, text, text), public.history_login(text, text), public.history_logout(text),
  public.history_load(text, bigint), public.history_save(text, bigint, text, jsonb), public.history_password(text, text, text)
  to anon;
