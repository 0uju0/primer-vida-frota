import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useViaturas } from '../lib/dados'
import { buscarEventos, CATEGORIAS, CATEGORIAS_MANUAIS, type Evento } from '../lib/calendario'
import type { Demanda } from '../lib/tipos'
import { fmtData, hoje, iso, somaDias } from '../lib/util'
import { Tag } from '../components/Tag'

type Form = { id?: number; titulo: string; tipo: string; inicio: string; fim: string; hora: string; viatura_id: number; motorista_id: string; parceiro_id: number; descricao: string }
type Opcao = { id: string | number; nome: string }
const VAZIO: Form = { titulo: '', tipo: 'manutencao', inicio: '', fim: '', hora: '', viatura_id: 0, motorista_id: '', parceiro_id: 0, descricao: '' }
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const VISOES = { mes: 'Mês', lista: 'Lista', viaturas: 'Por viatura' }

export default function Calendario() {
  const { vs } = useViaturas()
  const [visao, setVisao] = useState<keyof typeof VISOES>(() => window.innerWidth < 900 ? 'lista' : 'mes')
  const [mes, setMes] = useState(() => new Date(hoje().getFullYear(), hoje().getMonth(), 1))
  const [ev, setEv] = useState<Evento[]>([]), [atrasadas, setAtrasadas] = useState<Demanda[]>([]), [ocultas, setOcultas] = useState<string[]>([])
  const [form, setForm] = useState<Form | null>(null), [ver, setVer] = useState<Evento | null>(null), [msg, setMsg] = useState(''), [conflitos, setConflitos] = useState<string[]>([])
  const [mots, setMots] = useState<Opcao[]>([]), [pars, setPars] = useState<Opcao[]>([])

  const ultimo = new Date(mes.getFullYear(), mes.getMonth() + 1, 0)
  const ini = somaDias(mes, -mes.getDay()), semanas = Math.ceil((mes.getDay() + ultimo.getDate()) / 7)
  const dias = Array.from({ length: semanas * 7 }, (_, i) => somaDias(ini, i))
  const de = iso(dias[0]), ate = iso(dias[dias.length - 1])
  const carregar = useCallback(async () => {
    const h = iso(hoje())
    const [r, a] = await Promise.all([buscarEventos(de, ate), supabase.from('demandas').select('*').eq('status', 'aberta').or(`fim.lt.${h},and(fim.is.null,inicio.lt.${h})`).order('inicio')])
    setEv(r.eventos); setAtrasadas((a.data as Demanda[]) ?? []); if (r.erro) setMsg('Não foi possível carregar: ' + r.erro)
  }, [de, ate])
  useEffect(() => { carregar() }, [carregar])
  useEffect(() => {
    supabase.from('perfis').select('id,nome').eq('perfil', 'motorista').eq('ativo', true).order('nome').then(r => setMots(r.data ?? []))
    supabase.from('parceiros').select('id,nome').eq('ativo', true).order('nome').then(r => setPars(r.data ?? []))
  }, [])

  // Avisa, sem impedir, quando a viatura ou o motorista já tem algo no mesmo período ou a viatura está parada.
  const { inicio, fim, viatura_id, motorista_id, id: formId } = form ?? VAZIO
  useEffect(() => {
    if (!inicio || (!viatura_id && !motorista_id)) return setConflitos([])
    let atual = true
    const f = fim || inicio
    supabase.from('demandas').select('*').eq('status', 'aberta').lte('inicio', f).or(`fim.gte.${inicio},and(fim.is.null,inicio.gte.${inicio})`).then(({ data }) => {
      if (!atual) return
      const outras = ((data as Demanda[]) ?? []).filter(d => d.id !== formId), v = vs.find(x => x.id === viatura_id), avisos: string[] = []
      if (v && v.status !== 'operando') avisos.push(`${v.prefixo} não está operando agora.`)
      outras.forEach(d => {
        if (viatura_id && d.viatura_id === viatura_id) avisos.push(`${v?.prefixo ?? 'A viatura'} já tem "${d.titulo}" em ${fmtData(d.inicio)}${d.hora ? ' às ' + d.hora.slice(0, 5) : ''}.`)
        if (motorista_id && d.motorista_id === motorista_id) avisos.push(`O motorista já tem "${d.titulo}" em ${fmtData(d.inicio)}${d.hora ? ' às ' + d.hora.slice(0, 5) : ''}.`)
      })
      setConflitos(avisos)
    })
    return () => { atual = false }
  }, [inicio, fim, viatura_id, motorista_id, formId, vs])

  const abrir = (d: Demanda) => { setVer(null); setMsg(''); setForm({ id: d.id, titulo: d.titulo, tipo: d.tipo, inicio: d.inicio, fim: d.fim ?? '', hora: d.hora?.slice(0, 5) ?? '', viatura_id: d.viatura_id ?? 0, motorista_id: d.motorista_id ?? '', parceiro_id: d.parceiro_id ?? 0, descricao: d.descricao ?? '' }) }
  const nova = (data: string) => { setVer(null); setMsg(''); setForm({ ...VAZIO, inicio: data }) }
  async function salvar() {
    if (!form) return
    if (!form.titulo.trim() || !form.inicio) return setMsg('Preencha o título e a data.')
    if (form.fim && form.fim < form.inicio) return setMsg('A data final não pode ser antes da inicial.')
    const { id, ...c } = form
    const linha = { ...c, titulo: c.titulo.trim(), fim: c.fim || null, hora: c.hora || null, viatura_id: c.viatura_id || null, motorista_id: c.motorista_id || null, parceiro_id: c.parceiro_id || null, descricao: c.descricao || null }
    const { error } = id ? await supabase.from('demandas').update(linha).eq('id', id) : await supabase.from('demandas').insert(linha)
    if (error) return setMsg('Não foi salva: ' + error.message)
    setForm(null); setMsg('Demanda salva.'); carregar()
  }
  async function situacao(id: number, status: Demanda['status']) {
    const { error } = await supabase.from('demandas').update({ status }).eq('id', id)
    setMsg(error?.message ?? (status === 'feita' ? 'Demanda concluída.' : status === 'cancelada' ? 'Demanda cancelada.' : 'Demanda reaberta.')); setForm(null); setVer(null); carregar()
  }

  const visiveis = ev.filter(e => !ocultas.includes(e.tipo in CATEGORIAS ? e.tipo : 'outro'))
  const doDia = (d: string) => visiveis.filter(e => e.data <= d && e.fim >= d)
  const h = iso(hoje()), noMes = visiveis.filter(e => e.fim >= iso(mes) && e.data <= iso(ultimo))
  const clicar = (e: Evento) => e.demanda && !e.feita ? abrir(e.demanda) : (setForm(null), setVer(e))
  const botao = (e: Evento, comPrefixo = true) => <button key={e.chave} className={`ev cat-${e.tipo}${e.feita ? ' feita' : ''}`} title={`${CATEGORIAS[e.tipo] ?? 'Outro'}: ${e.titulo}`} onClick={() => clicar(e)}>{e.hora && `${e.hora} `}{comPrefixo && e.prefixo && <b>{e.prefixo} </b>}{e.titulo}</button>
  const mover = (n: number) => setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1))
  const nomeMes = mes.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  const diasDoMes = dias.filter(d => d.getMonth() === mes.getMonth())

  return (
    <>
      <div className="row barra">
        <button className="p g" onClick={() => mover(-1)} aria-label="Mês anterior">‹</button><h2 className="nome-mes">{nomeMes}</h2><button className="p g" onClick={() => mover(1)} aria-label="Próximo mês">›</button>
        <button className="p g" onClick={() => setMes(new Date(hoje().getFullYear(), hoje().getMonth(), 1))}>Hoje</button>
        <span className="visoes" role="group" aria-label="Visão">{Object.entries(VISOES).map(([k, n]) => <button key={k} aria-pressed={visao === k} onClick={() => setVisao(k as keyof typeof VISOES)}>{n}</button>)}</span>
        <button className="p" onClick={() => nova(h)}>Nova demanda</button>
      </div>
      <div className="row filtros" role="group" aria-label="Mostrar no calendário">{Object.entries(CATEGORIAS).map(([k, n]) => <button key={k} className={'cat-' + k} aria-pressed={!ocultas.includes(k)} onClick={() => setOcultas(o => o.includes(k) ? o.filter(x => x !== k) : [...o, k])}>{n}</button>)}</div>
      {msg && !form && <p role="status">{msg}</p>}

      {form && <div className="box"><b>{form.id ? 'Editar demanda' : 'Nova demanda'}</b>
        <div className="campos">
          <label className="campo dupla">O que precisa ser feito<input autoFocus placeholder="Levar a viatura para a oficina" value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} /></label>
          <label className="campo">Tipo<select value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })}>{CATEGORIAS_MANUAIS.map(k => <option key={k} value={k}>{CATEGORIAS[k]}</option>)}</select></label>
          <label className="campo">Data<input type="date" value={form.inicio} onChange={e => setForm({ ...form, inicio: e.target.value })} /></label>
          <label className="campo">Até (opcional)<input type="date" min={form.inicio} value={form.fim} onChange={e => setForm({ ...form, fim: e.target.value })} /></label>
          <label className="campo">Hora (opcional)<input type="time" value={form.hora} onChange={e => setForm({ ...form, hora: e.target.value })} /></label>
          <label className="campo">Viatura<select value={form.viatura_id} onChange={e => setForm({ ...form, viatura_id: +e.target.value })}><option value={0}>Nenhuma</option>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select></label>
          <label className="campo">Motorista<select value={form.motorista_id} onChange={e => setForm({ ...form, motorista_id: e.target.value })}><option value="">Nenhum</option>{mots.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
          <label className="campo">Parceiro<select value={form.parceiro_id} onChange={e => setForm({ ...form, parceiro_id: +e.target.value })}><option value={0}>Nenhum</option>{pars.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
          <label className="campo dupla">Detalhes<textarea rows={2} value={form.descricao} onChange={e => setForm({ ...form, descricao: e.target.value })} /><small>Não escreva dados de pacientes aqui.</small></label>
        </div>
        {conflitos.length > 0 && <ul className="alr" role="alert">{conflitos.map((c, i) => <li key={i} className="g2">{c}</li>)}</ul>}
        {msg && <p className="erro" role="alert">{msg}</p>}
        <div className="row"><button className="p" onClick={salvar}>Salvar demanda</button>{form.id && <><button className="p g" onClick={() => situacao(form.id!, 'feita')}>Marcar como feita</button><button className="p g" onClick={() => situacao(form.id!, 'cancelada')}>Cancelar demanda</button></>}<button className="p g" onClick={() => { setForm(null); setMsg('') }}>Fechar</button></div>
      </div>}
      {ver && <div className="box"><b>{ver.prefixo && ver.prefixo + ': '}{ver.titulo}</b><p>{fmtData(ver.data)}, {CATEGORIAS[ver.tipo] ?? 'Outro'}. {ver.demanda ? 'Já concluída.' : 'Esta data entra sozinha; para mudar, edite o cadastro de origem.'}</p>
        <div className="row">{ver.demanda && <button className="p g" onClick={() => situacao(ver.id, 'aberta')}>Reabrir</button>}<button className="p g" onClick={() => setVer(null)}>Fechar</button></div></div>}

      {atrasadas.length > 0 && <div className="box urg"><b>{atrasadas.length === 1 ? '1 demanda atrasada' : `${atrasadas.length} demandas atrasadas`}</b>
        <ul className="agenda">{atrasadas.map(d => <li key={d.id} className={'cat-' + d.tipo}><span className="quando">{fmtData(d.fim ?? d.inicio).slice(0, 5)}</span><span>{d.titulo}</span><button className="p s g" onClick={() => situacao(d.id, 'feita')}>Marcar como feita</button><button className="p s g" onClick={() => abrir(d)}>Remarcar</button></li>)}</ul></div>}

      {visao === 'mes' && <div className="rolar"><div className="mes">
        {DIAS.map(d => <div key={d} className="dia-nome">{d}</div>)}
        {dias.map(d => { const k = iso(d), l = doDia(k); return <div key={k} className={'dia' + (d.getMonth() !== mes.getMonth() ? ' fora-mes' : '') + (k === h ? ' hoje' : '')}>
          <button className="num" onClick={() => nova(k)} aria-label={`Nova demanda em ${fmtData(k)}`}>{d.getDate()}</button>{l.slice(0, 3).map(e => botao(e))}{l.length > 3 && <button className="mais" onClick={() => setVisao('lista')}>mais {l.length - 3}</button>}</div> })}</div></div>}
      {visao === 'lista' && <div className="box">{noMes.length ? <ul className="agenda">{noMes.map(e => <li key={e.chave} className={`cat-${e.tipo}${e.feita ? ' feita' : ''}`}>
        <span className="quando">{fmtData(e.data).slice(0, 5)}{e.fim !== e.data && ` a ${fmtData(e.fim).slice(0, 5)}`}{e.hora && ` ${e.hora}`}</span>
        <button className="linha" onClick={() => clicar(e)}>{e.prefixo && <b>{e.prefixo} </b>}{e.titulo}<small>{CATEGORIAS[e.tipo] ?? 'Outro'}</small></button>{e.feita && <Tag cor="ok">Feita</Tag>}{!e.feita && !e.demanda && e.data < h && <Tag cor="al">Vencido</Tag>}</li>)}</ul>
        : <p className="nota">Nada em {nomeMes}. Use "Nova demanda" para marcar algo.</p>}</div>}
      {visao === 'viaturas' && (vs.length ? <div className="rolar"><table className="linha-tempo"><thead><tr><th>Viatura</th>{diasDoMes.map(d => <th key={iso(d)} className={iso(d) === h ? 'hoje' : ''}>{d.getDate()}</th>)}</tr></thead>
        <tbody>{vs.map(v => <tr key={v.id}><td>{v.prefixo}</td>{diasDoMes.map(d => { const l = doDia(iso(d)).filter(e => e.prefixo === v.prefixo); return <td key={iso(d)} className={iso(d) === h ? 'hoje' : ''}>{l.map(e => <button key={e.chave} className={`ponto cat-${e.tipo}${e.feita ? ' feita' : ''}`} title={`${CATEGORIAS[e.tipo] ?? 'Outro'}: ${e.titulo}`} aria-label={`${v.prefixo}, ${fmtData(iso(d))}: ${e.titulo}`} onClick={() => clicar(e)}>{(CATEGORIAS[e.tipo] ?? 'Outro')[0]}</button>)}</td> })}</tr>)}</tbody></table></div>
        : <div className="box">Nenhuma viatura cadastrada ainda.</div>)}
    </>)
}
