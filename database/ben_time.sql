-- ============================================================
-- MIGRAÇÃO: lembrete de treino no Ben-Time (app Android tipo despertador)
-- Contrato avisos-celular: pafferreira/dev-tools, padroes/avisos-celular.md
-- Execute no Supabase SQL Editor (projeto benfit). Pode rodar mais de uma vez.
--
-- O celular não tem login do Supabase: ele se identifica por uma chave própria, que só lê os
-- lembretes de uma pessoa. O banco guarda só o sha256 da chave e do código de ligação, e o
-- acesso passa pelas funções abaixo (security definer), nunca direto pelas tabelas.
-- ============================================================

-- 1. Dias e horário do lembrete (um por pessoa). 0 = domingo ... 6 = sábado, horário de Brasília.
create table if not exists public.b_lembretes_treino (
    user_id       uuid primary key references public.b_users(id) on delete cascade,
    dias          smallint[] not null default '{}',
    horario       time not null default '18:00',
    ativo         boolean not null default true,
    criado_em     timestamptz not null default now(),
    atualizado_em timestamptz not null default now(),
    constraint b_ck_lembretes_treino_dias check (dias <@ array[0,1,2,3,4,5,6]::smallint[] and cardinality(dias) <= 7)
);

alter table public.b_lembretes_treino enable row level security;
revoke all on public.b_lembretes_treino from anon, authenticated;
grant select, insert, update on public.b_lembretes_treino to authenticated;
drop policy if exists b_lembretes_treino_dono on public.b_lembretes_treino;
create policy b_lembretes_treino_dono on public.b_lembretes_treino
    for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 2. Celulares ligados
create table if not exists public.b_aparelhos_relogio (
    id            uuid primary key default gen_random_uuid(),
    user_id       uuid not null references public.b_users(id) on delete cascade,
    nome          text not null default 'Ben-Time',
    chave_hash    text unique,
    codigo_hash   text,
    codigo_expira timestamptz,
    criado_em     timestamptz not null default now(),
    ligado_em     timestamptz,
    ultimo_uso    timestamptz,
    desligado_em  timestamptz
);
create index if not exists b_ix_aparelhos_relogio_user on public.b_aparelhos_relogio (user_id);
create index if not exists b_ix_aparelhos_relogio_codigo on public.b_aparelhos_relogio (codigo_hash);

-- A pessoa vê os próprios celulares, sem as colunas de hash. Gravar, só pelas funções.
alter table public.b_aparelhos_relogio enable row level security;
revoke all on public.b_aparelhos_relogio from anon, authenticated;
grant select (id, user_id, nome, ligado_em, ultimo_uso, desligado_em) on public.b_aparelhos_relogio to authenticated;
drop policy if exists b_aparelhos_relogio_ver on public.b_aparelhos_relogio;
create policy b_aparelhos_relogio_ver on public.b_aparelhos_relogio
    for select to authenticated using (auth.uid() = user_id);

-- 3. Tentativas erradas de ligação. RLS sem policy: ninguém acessa de fora.
create table if not exists public.b_aparelhos_relogio_tentativas (
    id        bigint generated always as identity primary key,
    criado_em timestamptz not null default now()
);
create index if not exists b_ix_aparelhos_relogio_tentativas_criado on public.b_aparelhos_relogio_tentativas (criado_em);
alter table public.b_aparelhos_relogio_tentativas enable row level security;
revoke all on public.b_aparelhos_relogio_tentativas from anon, authenticated;

-- 4. Funções

create or replace function public.b_calcular_sha256(p_texto text) returns text
language sql immutable set search_path = '' as
$$ select encode(sha256(convert_to(p_texto, 'UTF8')), 'hex') $$;

-- Gera o código de 6 números (10 minutos, uso único) para a pessoa logada.
create or replace function public.b_gerar_codigo_relogio() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    v_user   uuid := auth.uid();
    v_codigo text;
    v_expira timestamptz := now() + interval '10 minutes';
begin
    if v_user is null then
        raise exception 'Entre no Benfit para ligar um celular.' using errcode = '28000';
    end if;
    if (select count(*) from public.b_aparelhos_relogio
         where user_id = v_user and chave_hash is not null and desligado_em is null) >= 5 then
        return jsonb_build_object('erro', 'Já há 5 celulares ligados. Desligue um antes de ligar outro.');
    end if;
    -- Vale só o último código gerado.
    delete from public.b_aparelhos_relogio where user_id = v_user and chave_hash is null and desligado_em is null;
    loop
        v_codigo := lpad(((('x' || substr(md5(gen_random_uuid()::text), 1, 12))::bit(48)::bigint) % 1000000)::text, 6, '0');
        exit when not exists (select 1 from public.b_aparelhos_relogio
                               where codigo_hash = public.b_calcular_sha256(v_codigo) and codigo_expira > now());
    end loop;
    insert into public.b_aparelhos_relogio (user_id, codigo_hash, codigo_expira)
    values (v_user, public.b_calcular_sha256(v_codigo), v_expira);
    return jsonb_build_object('codigo', v_codigo, 'expira', v_expira);
end $$;

-- Troca o código pela chave criada no servidor do app (api/avisos.js).
-- Devolve o status HTTP do contrato em vez de lançar erro, para a tentativa errada ficar gravada.
create or replace function public.b_ligar_aparelho_relogio(p_codigo text, p_chave text, p_nome text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    v_id     uuid;
    v_expira timestamptz;
begin
    -- A função pode ser chamada por qualquer um, sem IP confiável: o limite é geral.
    -- 30 erros em 10 minutos deixam em 0,003% a chance de alguém acertar um código no chute.
    delete from public.b_aparelhos_relogio_tentativas where criado_em < now() - interval '1 day';
    if (select count(*) from public.b_aparelhos_relogio_tentativas
         where criado_em > now() - interval '10 minutes') >= 30 then
        return jsonb_build_object('status', 429, 'erro', 'Muitas tentativas. Espere alguns minutos.');
    end if;
    if p_chave is null or p_chave !~ '^bt_[0-9a-f]{64}$' then
        return jsonb_build_object('status', 400, 'erro', 'Pedido inválido.');
    end if;
    select id, codigo_expira into v_id, v_expira from public.b_aparelhos_relogio
     where codigo_hash = public.b_calcular_sha256(coalesce(p_codigo, '')) and chave_hash is null and desligado_em is null
     order by criado_em desc limit 1 for update;
    if v_id is null or v_expira <= now() then
        insert into public.b_aparelhos_relogio_tentativas default values;
        return case when v_id is null
            then jsonb_build_object('status', 404, 'erro', 'Código não encontrado. Gere outro no Benfit.')
            else jsonb_build_object('status', 410, 'erro', 'O código venceu. Gere outro no Benfit.') end;
    end if;
    update public.b_aparelhos_relogio
       set chave_hash = public.b_calcular_sha256(p_chave), codigo_hash = null, codigo_expira = null, ligado_em = now(),
           nome = coalesce(nullif(left(trim(regexp_replace(coalesce(p_nome, ''), '[[:cntrl:]]+', ' ', 'g')), 80), ''), 'Ben-Time')
     where id = v_id;
    return jsonb_build_object('status', 200);
end $$;

-- Dados do lembrete para a chave do celular; null se a chave não vale mais.
-- Marca o último uso só ao buscar os avisos (p_marcar_uso).
create or replace function public.b_consultar_lembrete_relogio(p_chave text, p_marcar_uso boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    v_id   uuid;
    v_user uuid;
begin
    if p_chave is null or p_chave !~ '^bt_[0-9a-f]{64}$' then return null; end if;
    select a.id, a.user_id into v_id, v_user
      from public.b_aparelhos_relogio a join public.b_users u on u.id = a.user_id
     where a.chave_hash = public.b_calcular_sha256(p_chave) and a.desligado_em is null and u.active is not false;
    if v_id is null then return null; end if;
    if p_marcar_uso then
        update public.b_aparelhos_relogio set ultimo_uso = now() where id = v_id;
    end if;
    return jsonb_build_object(
        'dias', coalesce((select to_jsonb(l.dias) from public.b_lembretes_treino l where l.user_id = v_user and l.ativo), '[]'::jsonb),
        'horario', (select to_char(l.horario, 'HH24:MI') from public.b_lembretes_treino l where l.user_id = v_user and l.ativo),
        'treino', (select w.title from public.b_workout_sessions s join public.b_workouts w on w.id = s.workout_id
                    where s.user_id = v_user order by s.started_at desc limit 1),
        'treinou_hoje', exists (select 1 from public.b_workout_sessions s
                                 where s.user_id = v_user and s.ended_at is not null
                                   and (s.started_at at time zone 'America/Sao_Paulo')::date = (now() at time zone 'America/Sao_Paulo')::date)
    );
end $$;

create or replace function public.b_desligar_aparelho_relogio(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
    update public.b_aparelhos_relogio set desligado_em = now(), chave_hash = null, codigo_hash = null
     where id = p_id and user_id = auth.uid() and desligado_em is null;
    return found;
end $$;

-- O Supabase libera as funções novas para todos: tira e devolve só o necessário.
revoke all on function public.b_calcular_sha256(text) from public, anon, authenticated;
revoke all on function public.b_gerar_codigo_relogio() from public, anon, authenticated;
revoke all on function public.b_desligar_aparelho_relogio(uuid) from public, anon, authenticated;
revoke all on function public.b_ligar_aparelho_relogio(text, text, text) from public, anon, authenticated;
revoke all on function public.b_consultar_lembrete_relogio(text, boolean) from public, anon, authenticated;
grant execute on function public.b_gerar_codigo_relogio() to authenticated;
grant execute on function public.b_desligar_aparelho_relogio(uuid) to authenticated;
grant execute on function public.b_ligar_aparelho_relogio(text, text, text) to anon;
grant execute on function public.b_consultar_lembrete_relogio(text, boolean) to anon;

-- A API do Supabase passa a enxergar as funções novas sem esperar.
notify pgrst, 'reload schema';
