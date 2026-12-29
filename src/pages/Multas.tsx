import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useViaturas } from '../lib/dados'
import { diasAte, fmtData, fmtReais } from '../lib/util'
import { TagPrazo } from '../components/Tag'

type M = { id: number; viatura_id: number; ocorrida_em: string; descricao: string; auto: string | null; valor: number | null; motorista_id: string | null; prazo: string | null; status: 'aberta' | 'encaminhada' | 'resolvida'; perfis: { nome: string } | null }
const STATUS = { aberta: 'Aberta', encaminhada: 'Encaminhada', resolvida: 'Resolvida' }
const VAZIO = { viatura_id: 0, quando: '', descricao: '', auto: '', valor: '', motorista_id: '', prazo: '' }

export default function Multas() {
  const { vs, pref } = useViaturas()
  const [ms, setMs] = useState<M[]>([]), [mots, setMots] = useState<{ id: string; nome: string }[]>([]), [f, setF] = useState(VAZIO), [msg, setMsg] = useState(''), [achado, setAchado] = useState('')
  const carregar = () => supabase.from('multas').select('*, perfis(nome)').order('ocorrida_em', { ascending: false }).then(r => setMs((r.data as M[]) ?? []))
  useEffect(() => { carregar(); supabase.from('perfis').select('id,nome').eq('perfil', 'motorista').order('nome').then(r => setMots(r.data ?? [])) }, [])
  // Quem estava com a viatura naquela hora, pelos turnos registrados.
  useEffect(() => {
    setAchado(''); if (!f.viatura_id || !f.quando) return
    let atual = true
    const t = new Date(f.quando).toISOString()
    supabase.from('turnos').select('motorista_id, perfis(nome)').eq('viatura_id', f.viatura_id).lte('inicio', t).or(`fim.is.null,fim.gte.${t}`).order('inicio', { ascending: false }).then(({ data }) => {
      if (!atual) return
      const l = (data ?? []) as unknown as { motorista_id: string; perfis: { nome: string } | null }[]
      setAchado(l.length === 1 ? `Pelos turnos, era ${l[0].perfis?.nome}.` : l.length ? `Há mais de um turno neste horário: ${l.map(x => x.perfis?.nome).join(', ')}.` : 'Nenhum turno registrado neste horário.')
      if (l.length === 1) setF(x => ({ ...x, motorista_id: l[0].motorista_id }))
    })
    return () => { atual = false }
  }, [f.viatura_id, f.quando])
  async function salvar() {
    if (!f.viatura_id || !f.quando || !f.descricao.trim()) return setMsg('Preencha viatura, data e hora, e a infração.')
    const { error } = await supabase.from('multas').insert({ viatura_id: f.viatura_id, ocorrida_em: new Date(f.quando).toISOString(), descricao: f.descricao.trim(), auto: f.auto || null, valor: f.valor ? +f.valor : null, motorista_id: f.motorista_id || null, prazo: f.prazo || null })
    setMsg(error ? 'Não foi salva: ' + error.message : 'Multa registrada.'); if (!error) { setF(VAZIO); carregar() }
  }
  const mudar = async (id: number, status: M['status']) => { const { error } = await supabase.from('multas').update({ status }).eq('id', id); setMsg(error?.message ?? ''); carregar() }
  return (
    <>
      <details className="box novo" open={!ms.length}><summary>Registrar multa</summary><div className="campos">
        <label className="campo">Viatura<select value={f.viatura_id} onChange={e => setF({ ...f, viatura_id: +e.target.value })}><option value={0}>Escolha…</option>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}{v.placa && ` (${v.placa})`}</option>)}</select></label>
        <label className="campo">Data e hora da infração<input type="datetime-local" value={f.quando} onChange={e => setF({ ...f, quando: e.target.value })} /></label>
        <label className="campo">Motorista<select value={f.motorista_id} onChange={e => setF({ ...f, motorista_id: e.target.value })}><option value="">Não identificado</option>{mots.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>{achado && <small>{achado}</small>}</label>
        <label className="campo">Prazo da notificação<input type="date" value={f.prazo} onChange={e => setF({ ...f, prazo: e.target.value })} /></label>
        <label className="campo">Infração<input value={f.descricao} onChange={e => setF({ ...f, descricao: e.target.value })} /></label>
        <label className="campo">Número do auto<input value={f.auto} onChange={e => setF({ ...f, auto: e.target.value })} /></label>
        <label className="campo">Valor (R$)<input type="number" inputMode="decimal" step="0.01" value={f.valor} onChange={e => setF({ ...f, valor: e.target.value })} /></label></div>
        <button className="p" onClick={salvar}>Registrar multa</button></details>
      {msg && <p role="status">{msg}</p>}
      {ms.length > 0 && <div className="rolar"><table><thead><tr><th>Quando</th><th>Viatura</th><th>Infração</th><th>Motorista</th><th>Valor</th><th>Prazo</th><th>Situação</th></tr></thead><tbody>{ms.map(m => <tr key={m.id}>
        <td>{new Date(m.ocorrida_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</td><td>{pref(m.viatura_id)}</td><td>{m.descricao}{m.auto && <div className="nota">{m.auto}</div>}</td><td>{m.perfis?.nome ?? 'Não identificado'}</td><td>{m.valor != null ? fmtReais(m.valor) : '—'}</td>
        <td>{fmtData(m.prazo)} {m.prazo && m.status === 'aberta' && <TagPrazo dias={diasAte(m.prazo)} />}</td><td><select aria-label="Situação" value={m.status} onChange={e => mudar(m.id, e.target.value as M['status'])}>{Object.entries(STATUS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></td></tr>)}</tbody></table></div>}
    </>)
}
