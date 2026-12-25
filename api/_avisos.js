// Contrato avisos-celular, versão 1 (pafferreira/dev-tools, padroes/avisos-celular.md).
// Funções puras do lembrete de treino, testadas em test/avisos.test.js.

export const FONTE = { app: 'benfit-treinos', nome: 'Benfit Treinos', cor: '#034EA2' };
const DIAS = 7;
const DIA_MS = 24 * 60 * 60 * 1000;
// Horário de Brasília. O Brasil não tem horário de verão desde 2019.
const FUSO = '-03:00';
const FUSO_MS = -3 * 60 * 60 * 1000;

/** Resposta do GET: um lembrete por dia escolhido, nos próximos 7 dias. */
export const montarAvisos = ({ dias, horario, treino, treinou_hoje: treinouHoje }, site, agora = new Date()) => {
    const avisos = [];
    const escolhidos = new Set(Array.isArray(dias) ? dias : []);
    const t = agora.getTime();
    if (/^\d{2}:\d{2}$/.test(horario || '')) {
        for (let i = 0; i <= DIAS; i++) {
            const local = new Date(t + FUSO_MS + i * DIA_MS); // os campos UTC desta data são os de Brasília
            const dia = local.toISOString().slice(0, 10);
            const quando = `${dia}T${horario}:00${FUSO}`;
            const instante = Date.parse(quando);
            if (!escolhidos.has(local.getUTCDay()) || instante <= t || instante > t + DIAS * DIA_MS) continue;
            if (i === 0 && treinouHoje) continue;
            avisos.push({
                id: `treino-${dia.replaceAll('-', '')}T${horario.replace(':', '')}`,
                quando,
                titulo: 'Hora do treino',
                titulo_publico: 'Hora do treino',
                texto: treino ? `Seu plano: ${treino}`.slice(0, 200) : 'Abra o Benfit e escolha o treino de hoje.',
                link: `${site}/`,
                acoes: ['feito', 'adiar'],
            });
        }
    }
    return { versao: 1, ...FONTE, gerado_em: agora.toISOString(), avisos };
};
