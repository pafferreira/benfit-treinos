import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duracaoSessaoMinutos, sessaoRetomavel, SESSAO_MAX_MINUTOS } from '../src/lib/sessao.js';

const agora = Date.parse('2026-12-08T12:00:00Z');
const horasAtras = (h) => new Date(agora - h * 3600000).toISOString();

test('sessão aberta há pouco pode ser retomada', () => {
    assert.equal(sessaoRetomavel(horasAtras(0.5), agora), true);
    assert.equal(sessaoRetomavel(horasAtras(6), agora), true);
});

test('sessão esquecida de outro dia não é retomada', () => {
    assert.equal(sessaoRetomavel(horasAtras(6.1), agora), false);
    assert.equal(sessaoRetomavel(horasAtras(72), agora), false);
});

test('sem início, início inválido ou no futuro não é retomável', () => {
    assert.equal(sessaoRetomavel(null, agora), false);
    assert.equal(sessaoRetomavel('lixo', agora), false);
    assert.equal(sessaoRetomavel(horasAtras(-1), agora), false);
});

test('duração normal em minutos, mínimo 1', () => {
    assert.equal(duracaoSessaoMinutos(horasAtras(1), new Date(agora).toISOString()), 60);
    assert.equal(duracaoSessaoMinutos(horasAtras(0), null), 1);
    assert.equal(duracaoSessaoMinutos(null, null), 0);
});

test('duração nunca passa do teto, mesmo com datas de dias diferentes', () => {
    assert.equal(duracaoSessaoMinutos(horasAtras(900), new Date(agora).toISOString()), SESSAO_MAX_MINUTOS);
});
