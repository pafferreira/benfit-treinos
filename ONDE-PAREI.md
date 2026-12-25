# Onde parei — 24/12/2026

> Atualize ao fim de cada sessão longa: a data do título e os **Próximos passos** aparecem no painel do hub (`dev-tools`).
> Este repositório é público: não escreva aqui dados pessoais nem chaves.

## Pronto
- v2.4.3 (07/12/2026): sessão de treino esquecida não é mais retomada em outro dia, e a duração tem teto.
- Tag e Release do GitHub criados pelo `tag-versao.yml`.
- Lembrete de treino no Ben-Time: Perfil → Lembrete de Treino, `api/avisos.js` (contrato avisos-celular) e `database/ben_time.sql`.

## Próximos passos
- Confirmar se `database/fix_sessoes_esquecidas.sql` já foi aplicado. Se não foi, rodar no SQL Editor, com backup antes.
- Com o PAF: rodar `database/ben_time.sql` no SQL Editor do Supabase (projeto benfit) antes de publicar o lembrete de treino. Sem ela, a tela avisa que não foi possível abrir.
- Com o PAF: testar o lembrete num celular com a versão nova do Ben-Time (ligar pelo QR code, salvar dias e horário, conferir o alarme).
