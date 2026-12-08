-- Benfit Treinos: corrige o histórico de sessões "retomadas" dias depois.
-- Causa (corrigida no app em src/lib/sessao.js): uma sessão não finalizada era
-- retomada em outro dia, e a duração e as calorias contavam desde o primeiro dia.
-- NÃO roda sozinho. Rodar no SQL Editor do projeto benfit, um passo de cada vez.

-- 1. Conferir o que será corrigido (sessões finalizadas com mais de 4 h).
select id, user_id, started_at, ended_at,
       round(extract(epoch from (ended_at - started_at)) / 60) as minutos,
       calories_burned
  from public.b_workout_sessions
 where ended_at - started_at > interval '4 hours'
 order by started_at;

-- 2. Backup: copiar o resultado do passo 1 (Export -> CSV) antes de seguir.

-- 3. Correção: a duração real é desconhecida; as calorias calculadas sobre dias
--    ficam vazias, e o fim da sessão passa a ser o último exercício feito no
--    mesmo dia do início (ou o próprio início, se não houver).
begin;

update public.b_workout_sessions s
   set calories_burned = null,
       ended_at = coalesce(
         (select max(l.created_at) from public.b_session_logs l
           where l.session_id = s.id
             and l.created_at >= s.started_at
             and l.created_at < s.started_at + interval '4 hours'),
         s.started_at)
 where s.ended_at - s.started_at > interval '4 hours';

-- conferir: deve voltar 0
select count(*) from public.b_workout_sessions where ended_at - started_at > interval '4 hours';

commit;  -- ou rollback; se algo parecer errado

-- Sessões nunca finalizadas (ended_at nulo) ficam como estão: o app já as
-- ignora ao contar treinos feitos e não as retoma mais.
