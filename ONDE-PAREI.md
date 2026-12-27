# Onde parei — 27/12/2026

> Atualize ao fim de cada sessão longa: a data do título e os **Próximos passos** aparecem no painel do hub (`dev-tools`).
> Este repositório é público: não escreva aqui dados pessoais nem chaves.

## Pronto
- v2.4.3 (07/12/2026): sessão de treino esquecida não é mais retomada em outro dia, e a duração tem teto.
- Tag e Release do GitHub criados pelo `tag-versao.yml`.
- Lembrete de treino no Ben-Time: Perfil → Lembrete de Treino, `api/avisos.js` (contrato avisos-celular) e `database/ben_time.sql`.
- Banco: `database/ben_time.sql` aplicado no Supabase (projeto benfit) em 27/12/2026. `database/fix_sessoes_esquecidas.sql` não é mais necessário: não há sessão com mais de 4 horas.

## Próximos passos
- Com o PAF: testar o lembrete num celular com a versão nova do Ben-Time (ligar pelo QR code, salvar dias e horário, conferir o alarme).
