// Regras de tempo da sessão de treino (sem dependências, testadas em test/sessao.test.js).
//
// Uma sessão que não foi finalizada não pode ser "retomada" dias depois: a
// duração passaria a contar desde o primeiro dia (houve sessões com 50 mil
// minutos e 600 mil kcal). Passado o limite, a sessão antiga é abandonada e o
// próximo exercício marcado abre uma sessão nova.

export const SESSAO_MAX_HORAS_ABERTA = 6;
export const SESSAO_MAX_MINUTOS = 240;

/** A sessão sem ended_at ainda pode ser retomada? */
export function sessaoRetomavel(startedAt, agora = Date.now()) {
    if (!startedAt) return false;
    const inicio = new Date(startedAt).getTime();
    if (Number.isNaN(inicio)) return false;
    const decorrido = agora - inicio;
    return decorrido >= 0 && decorrido <= SESSAO_MAX_HORAS_ABERTA * 3600000;
}

/** Duração em minutos entre o início e o último exercício feito (mínimo 1, máximo 240). */
export function duracaoSessaoMinutos(startedAt, lastDoneAt) {
    if (!startedAt) return 0;
    const inicio = new Date(startedAt).getTime();
    const fim = lastDoneAt ? new Date(lastDoneAt).getTime() : inicio;
    if (Number.isNaN(inicio) || Number.isNaN(fim)) return 1;
    const minutos = Math.round(Math.max(0, fim - inicio) / 60000);
    return Math.min(SESSAO_MAX_MINUTOS, Math.max(1, minutos));
}
