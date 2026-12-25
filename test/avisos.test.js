import test from 'node:test';
import assert from 'node:assert/strict';
import { montarAvisos } from '../api/_avisos.js';
import { criarHandler } from '../api/avisos.js';

const SITE = 'https://exemplo.test';
// Quinta-feira, 24/12/2026, 22h30 em Brasília (já é sexta em UTC).
const AGORA = new Date('2026-12-25T01:30:00Z');
const TODOS = [0, 1, 2, 3, 4, 5, 6];
const quandos = (dados, agora = AGORA) => montarAvisos(dados, SITE, agora).avisos.map(a => a.quando);

test('o dia da semana é o de Brasília, não o de UTC', () => {
    assert.deepEqual(quandos({ dias: [4], horario: '23:00' }), ['2026-12-24T23:00:00-03:00']);
    assert.deepEqual(quandos({ dias: [5], horario: '06:30' }), ['2026-12-25T06:30:00-03:00']);
});

test('só os próximos 7 dias, sem o horário que já passou', () => {
    const r = quandos({ dias: TODOS, horario: '18:00' });
    assert.equal(r.length, 7);
    assert.equal(r[0], '2026-12-25T18:00:00-03:00');
    assert.equal(r[6], '2026-12-31T18:00:00-03:00');
    assert.equal(quandos({ dias: TODOS, horario: '23:00' }).length, 7);
});

test('quem já treinou hoje não recebe o lembrete de hoje', () => {
    assert.deepEqual(quandos({ dias: [4], horario: '23:00', treinou_hoje: true }), []);
    assert.equal(quandos({ dias: TODOS, horario: '23:00', treinou_hoje: true })[0], '2026-12-25T23:00:00-03:00');
});

test('sem lembrete configurado a lista vem vazia', () => {
    assert.deepEqual(quandos({ dias: [], horario: null }), []);
    assert.deepEqual(quandos({ dias: TODOS, horario: null }), []);
});

test('formato do contrato', () => {
    const r = montarAvisos({ dias: [5], horario: '06:30', treino: 'Força A' }, SITE, AGORA);
    assert.equal(r.versao, 1);
    assert.equal(r.app, 'benfit-treinos');
    assert.deepEqual(r.avisos, [{
        id: 'treino-20261225T0630', quando: '2026-12-25T06:30:00-03:00', titulo: 'Hora do treino',
        titulo_publico: 'Hora do treino', texto: 'Seu plano: Força A', link: 'https://exemplo.test/', acoes: ['feito', 'adiar'],
    }]);
});

const chamar = async (req, rpc) => {
    const res = {
        headers: {},
        setHeader(k, v) { this.headers[k] = v; },
        status(s) { this.statusCode = s; return this; },
        json(j) { this.corpo = j; return this; },
    };
    await criarHandler(rpc)({ headers: {}, ...req }, res);
    return res;
};

test('GET sem chave válida devolve 401', async () => {
    const r = await chamar({ method: 'GET' }, async () => null);
    assert.equal(r.statusCode, 401);
});

test('ligar devolve a chave criada e repassa os erros do banco', async () => {
    let enviado;
    const corpo = { acao: 'ligar', codigo: '123456', aparelho: 'Ben-Time · Teste' };
    const ok = await chamar({ method: 'POST', body: corpo }, async (f, p) => { enviado = p; return { status: 200 }; });
    assert.equal(ok.statusCode, 200);
    assert.match(ok.corpo.chave, /^bt_[0-9a-f]{64}$/);
    assert.equal(enviado.p_chave, ok.corpo.chave);
    assert.equal(ok.corpo.app, 'benfit-treinos');
    const vencido = await chamar({ method: 'POST', body: corpo }, async () => ({ status: 410, erro: 'venceu' }));
    assert.equal(vencido.statusCode, 410);
    assert.equal(vencido.corpo.chave, undefined);
    const curto = await chamar({ method: 'POST', body: { acao: 'ligar', codigo: '12' } }, async () => assert.fail('não consulta'));
    assert.equal(curto.statusCode, 400);
});

test('responder confirma sem marcar o uso; falha do banco vira 503', async () => {
    const req = { method: 'POST', headers: { authorization: 'Bearer bt_x' }, body: { acao: 'responder', respostas: [] } };
    let parametros;
    const r = await chamar(req, async (f, p) => { parametros = p; return { dias: [] }; });
    assert.deepEqual(r.corpo, { ok: true });
    assert.equal(parametros.p_marcar_uso, false);
    const falha = await chamar(req, async () => { throw new Error('fora do ar'); });
    assert.equal(falha.statusCode, 503);
});
