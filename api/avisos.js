// Ben-Time (app Android tipo despertador). O contrato pede /api/avisos.php; o vercel.json aponta para cá.
//   GET                                       -> lembretes de treino dos próximos 7 dias
//   POST { acao: "ligar", codigo, aparelho }  -> troca o código de 6 números pela chave do celular
//   POST { acao: "responder", respostas }     -> só confirma: "feito" e "adiar" não mudam nada no Benfit
// Não usa o login do Supabase: o celular tem uma chave própria, que só lê os lembretes (database/ben_time.sql).
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { getBearerToken, getSupabaseConfig } from './_conversation-history.js';
import { FONTE, montarAvisos } from './_avisos.js';

const DESLIGADO = 'Este celular não está ligado ao Benfit. Ligue de novo pelo QR code.';
const SITE = 'https://benfit-treinos.vercel.app';

const chamarBanco = async (funcao, parametros) => {
    const { url, anonKey } = getSupabaseConfig();
    if (!url || !anonKey) throw new Error('Supabase não configurado.');
    const cliente = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await cliente.rpc(funcao, parametros);
    if (error) throw new Error(`${funcao}: ${error.message}`);
    return data;
};

export const criarHandler = (rpc = chamarBanco) => async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const consultar = (marcarUso) => rpc('b_consultar_lembrete_relogio', {
        p_chave: getBearerToken(req),
        p_marcar_uso: marcarUso,
    });

    try {
        if (req.method === 'GET') {
            const dados = await consultar(true);
            if (!dados) return res.status(401).json({ erro: DESLIGADO });
            return res.status(200).json(montarAvisos(dados, SITE));
        }
        if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });

        const corpo = req.body && typeof req.body === 'object' ? req.body : {};
        if (corpo.acao === 'ligar') {
            const codigo = String(corpo.codigo ?? '');
            if (!/^\d{6}$/.test(codigo)) return res.status(400).json({ erro: 'O código de ligação tem 6 números.' });
            const chave = `bt_${randomBytes(32).toString('hex')}`;
            const r = await rpc('b_ligar_aparelho_relogio', {
                p_codigo: codigo,
                p_chave: chave,
                p_nome: String(corpo.aparelho ?? '').slice(0, 80),
            });
            if (r?.status !== 200) return res.status(r?.status || 500).json({ erro: r?.erro || 'Não foi possível ligar.' });
            return res.status(200).json({ chave, ...FONTE });
        }
        if (corpo.acao === 'responder') {
            if (!await consultar(false)) return res.status(401).json({ erro: DESLIGADO });
            return res.status(200).json({ ok: true });
        }
        return res.status(400).json({ erro: 'Ação desconhecida.' });
    } catch (error) {
        console.error('[api/avisos]', error.message);
        return res.status(503).json({ erro: 'Serviço indisponível. Tente mais tarde.' });
    }
};

export default criarHandler();
