import { useCallback, useEffect, useMemo, useState } from 'react';
import { Smartphone, Trash2 } from 'lucide-react';
import qrcode from 'qrcode-generator';
import Modal from './Modal';
import {
    PAGINA_INSTALAR, desligarCelular, gerarCodigo, lerLembrete, listarCelulares, salvarLembrete,
} from '../services/lembrete';
import './LembreteTreino.css';

const DIAS = [
    ['Dom', 'Domingo'], ['Seg', 'Segunda'], ['Ter', 'Terça'], ['Qua', 'Quarta'],
    ['Qui', 'Quinta'], ['Sex', 'Sexta'], ['Sáb', 'Sábado'],
];
const ESPERA_LIGAR_MS = 4000;

const avisar = (message, type) => window.dispatchEvent(new CustomEvent('app-toast', { detail: { message, type } }));
const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

const QrCode = ({ texto }) => {
    const { lado, caminho } = useMemo(() => {
        const qr = qrcode(0, 'M');
        qr.addData(texto);
        qr.make();
        const n = qr.getModuleCount();
        let d = '';
        for (let l = 0; l < n; l++) for (let c = 0; c < n; c++) if (qr.isDark(l, c)) d += `M${c + 4} ${l + 4}h1v1h-1z`;
        return { lado: n + 8, caminho: d };
    }, [texto]);
    return (
        <svg className="lembrete-qr" viewBox={`0 0 ${lado} ${lado}`} role="img" aria-label="QR code para ligar o Ben-Time" shapeRendering="crispEdges">
            <path d={caminho} />
        </svg>
    );
};

const Conteudo = ({ userId }) => {
    const [lembrete, setLembrete] = useState(null);
    const [celulares, setCelulares] = useState([]);
    const [falhou, setFalhou] = useState(false);
    const [ocupado, setOcupado] = useState(false);
    const [ligacao, setLigacao] = useState(null);
    const [vencido, setVencido] = useState(false);
    const [confirmar, setConfirmar] = useState(null);

    const carregar = useCallback(async () => {
        try {
            const [l, c] = await Promise.all([lerLembrete(userId), listarCelulares(userId)]);
            setLembrete(l);
            setCelulares(c);
            setFalhou(false);
        } catch (e) {
            console.error('Lembrete de treino:', e.message);
            setFalhou(true);
        }
    }, [userId]);

    useEffect(() => { carregar(); }, [carregar]);

    // Com o código na tela, espera o celular aparecer na lista ou o código vencer.
    useEffect(() => {
        if (!ligacao) return undefined;
        const antes = new Set(celulares.map(c => c.id));
        const timer = setInterval(async () => {
            if (Date.now() > new Date(ligacao.expira).getTime()) {
                setLigacao(null);
                setVencido(true);
                return;
            }
            const lista = await listarCelulares(userId).catch(() => null);
            if (lista?.some(c => !antes.has(c.id))) {
                setCelulares(lista);
                setLigacao(null);
                avisar('Celular ligado ao Benfit.', 'success');
            }
        }, ESPERA_LIGAR_MS);
        return () => clearInterval(timer);
    }, [ligacao, celulares, userId]);

    const executar = async (acao, erroPadrao) => {
        setOcupado(true);
        try {
            await acao();
        } catch (e) {
            console.error('Lembrete de treino:', e.message);
            avisar(e.paraPessoa ? e.message : erroPadrao, 'error');
        } finally {
            setOcupado(false);
        }
    };

    if (falhou) {
        return (
            <div className="lembrete">
                <p>Não foi possível abrir o lembrete. Confira a internet e tente de novo.</p>
                <button type="button" className="btn-secondary" onClick={carregar}>Tentar de novo</button>
            </div>
        );
    }
    if (!lembrete) return <p className="lembrete" role="status">Carregando...</p>;

    const semDias = lembrete.ativo && lembrete.dias.length === 0;
    const alternarDia = (d) => setLembrete(l => ({
        ...l, salvo: false, dias: l.dias.includes(d) ? l.dias.filter(x => x !== d) : [...l.dias, d],
    }));

    const salvar = (ev) => {
        ev.preventDefault();
        executar(async () => {
            await salvarLembrete(userId, lembrete);
            setLembrete({ ...lembrete, salvo: true });
            avisar(celulares.length ? 'Lembrete salvo. O celular atualiza em até 3 horas, ou na hora ao abrir o Ben-Time e tocar em Sincronizar.' : 'Lembrete salvo. Agora ligue o celular.', 'success');
        }, 'Não foi possível salvar. Tente de novo.');
    };
    const ligar = () => executar(async () => {
        setVencido(false);
        setLigacao(await gerarCodigo());
    }, 'Não foi possível gerar o código. Tente de novo.');
    const desligar = (id) => {
        if (confirmar !== id) return setConfirmar(id);
        return executar(async () => {
            await desligarCelular(id);
            setConfirmar(null);
            setCelulares(await listarCelulares(userId));
            avisar('Celular desligado.', 'success');
        }, 'Não foi possível desligar. Tente de novo.');
    };

    return (
        <div className="lembrete">
            <form onSubmit={salvar}>
                <p>O app Ben-Time toca no seu celular Android na hora do treino, como um despertador, mesmo sem internet.</p>
                <label className="lembrete-ativo">
                    <input type="checkbox" checked={lembrete.ativo}
                        onChange={(e) => setLembrete({ ...lembrete, ativo: e.target.checked, salvo: false })} />
                    Lembrar do treino
                </label>
                <fieldset disabled={!lembrete.ativo}>
                    <legend>Dias</legend>
                    <div className="lembrete-dias">
                        {DIAS.map(([curto, nome], d) => (
                            <button key={nome} type="button" aria-label={nome} aria-pressed={lembrete.dias.includes(d)}
                                onClick={() => alternarDia(d)}>{curto}</button>
                        ))}
                    </div>
                    {semDias && <p className="lembrete-erro">Escolha pelo menos um dia.</p>}
                    <label className="lembrete-hora">
                        Horário (de Brasília)
                        <input type="time" required value={lembrete.horario}
                            onChange={(e) => setLembrete({ ...lembrete, horario: e.target.value, salvo: false })} />
                    </label>
                </fieldset>
                <button type="submit" className="btn-primary" disabled={ocupado || semDias || lembrete.salvo}>
                    {lembrete.salvo ? 'Lembrete salvo' : 'Salvar lembrete'}
                </button>
            </form>

            <section>
                <h3>Celulares ligados</h3>
                {celulares.length === 0 && <p>Nenhum celular ligado. Instale o Ben-Time e ligue pelo QR code.</p>}
                {celulares.map(c => (
                    <div key={c.id} className="lembrete-celular">
                        <Smartphone size={20} aria-hidden="true" />
                        <div>
                            <b>{c.nome}</b>
                            <span>{c.ultimo_uso ? `Última atualização: ${dataHora(c.ultimo_uso)}` : 'Ainda não buscou os lembretes'}</span>
                        </div>
                        <button type="button" className="btn-danger" disabled={ocupado} onClick={() => desligar(c.id)}
                            aria-label={confirmar === c.id ? `Confirmar: desligar ${c.nome}` : `Desligar ${c.nome}`}>
                            {confirmar === c.id ? 'Confirmar' : <Trash2 size={18} aria-hidden="true" />}
                        </button>
                    </div>
                ))}
                {vencido && <p className="lembrete-erro" role="status">O código venceu. Gere outro.</p>}
                {ligacao ? (
                    <div className="lembrete-ligar">
                        <p>No Ben-Time, toque em <b>Sites → Ler QR code</b>:</p>
                        <QrCode texto={ligacao.link} />
                        <p>Ou digite o endereço <b>{ligacao.fonte}</b> e o código:</p>
                        <strong className="lembrete-codigo">{ligacao.codigo}</strong>
                        <p>Vale até {new Date(ligacao.expira).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} e só uma vez.</p>
                        <a className="btn-secondary" href={ligacao.link}>Abrir no Ben-Time deste celular</a>
                    </div>
                ) : (
                    <button type="button" className="btn-secondary" disabled={ocupado} onClick={ligar}>Ligar ao Ben-Time</button>
                )}
                <a className="lembrete-instalar" href={PAGINA_INSTALAR} target="_blank" rel="noreferrer">Instalar o Ben-Time</a>
            </section>
        </div>
    );
};

const LembreteTreino = ({ isOpen, onClose, userId }) => (
    <Modal isOpen={isOpen} onClose={onClose} title="Lembrete de treino">
        <Conteudo userId={userId} />
    </Modal>
);

export default LembreteTreino;
