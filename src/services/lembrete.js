// Lembrete de treino no Ben-Time (database/ben_time.sql e api/avisos.js).
import { supabase } from '../lib/supabase';

export const PAGINA_INSTALAR = 'https://saude.benfit.site/ben-time';

const LEMBRETE_PADRAO = { dias: [1, 2, 3, 4, 5], horario: '18:00', ativo: true };

/** Lembrete salvo, ou a sugestão inicial com salvo = false. */
export const lerLembrete = async (userId) => {
    const { data, error } = await supabase
        .from('b_lembretes_treino')
        .select('dias, horario, ativo')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) throw error;
    return data
        ? { dias: data.dias, horario: data.horario.slice(0, 5), ativo: data.ativo, salvo: true }
        : { ...LEMBRETE_PADRAO, salvo: false };
};

export const salvarLembrete = async (userId, { dias, horario, ativo }) => {
    const { error } = await supabase.from('b_lembretes_treino').upsert({
        user_id: userId,
        dias: [...dias].sort(),
        horario,
        ativo,
        atualizado_em: new Date().toISOString(),
    });
    if (error) throw error;
};

export const listarCelulares = async (userId) => {
    const { data, error } = await supabase
        .from('b_aparelhos_relogio')
        .select('id, nome, ligado_em, ultimo_uso')
        .eq('user_id', userId)
        .is('desligado_em', null)
        .not('ligado_em', 'is', null)
        .order('ligado_em', { ascending: false });
    if (error) throw error;
    return data || [];
};

/** Código de 6 números (10 minutos, uso único) e o link que vai no QR code. */
export const gerarCodigo = async () => {
    const { data, error } = await supabase.rpc('b_gerar_codigo_relogio');
    if (error) throw error;
    if (data.erro) throw Object.assign(new Error(data.erro), { paraPessoa: true });
    const fonte = window.location.host;
    return { codigo: data.codigo, expira: data.expira, fonte, link: `bentime://ligar?fonte=${encodeURIComponent(fonte)}&codigo=${data.codigo}` };
};

export const desligarCelular = async (id) => {
    const { error } = await supabase.rpc('b_desligar_aparelho_relogio', { p_id: id });
    if (error) throw error;
};
