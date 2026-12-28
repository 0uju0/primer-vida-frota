import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useMeuTurno, useViaturas } from '../lib/dados'

type Ab = { id: number; viatura_id: number; litros: number; valor: number; km: number; feito_em: string; perfis: { nome: string } | null }

export default function Abastecimento() {
  const { vs, pref } = useViaturas(true)
  const [lista, setLista] = useState<Ab[]>([]), [f, setF] = useState({ viatura_id: 0, litros: 0, valor: 0, km: 0 }), [msg, setMsg] = useState('')
  const carregar = () => supabase.from('abastecimentos').select('*, perfis(nome)').order('feito_em', { ascending: false }).limit(300).then(r => setLista((r.data as Ab[]) ?? []))
  useEffect(() => { carregar() }, [])
  const { turno } = useMeuTurno()
  useEffect(() => { if (turno) setF(f => f.viatura_id ? f : { ...f, viatura_id: turno.viatura_id }) }, [turno])
  async function salvar() {
    if (!f.viatura_id || !f.litros || !f.km) return setMsg('Preencha viatura, litros e km.')
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase.from('abastecimentos').insert({ ...f, feito_por: u.user?.id })
    setMsg(error ? 'Erro: ' + error.message : 'Abastecimento registrado.'); if (!error) { setF({ ...f, litros: 0, valor: 0, km: 0 }); carregar() }
  }
  const consumo = vs.map(v => { const l = lista.filter(a => a.viatura_id === v.id).sort((a, b) => a.km - b.km); if (l.length < 2) return null
    const km = l[l.length - 1].km - l[0].km, lit = l.slice(1).reduce((s, a) => s + Number(a.litros), 0), r = l.reduce((s, a) => s + Number(a.valor), 0)
    return { v: v.prefixo, km, kml: lit ? km / lit : 0, r } }).filter(Boolean) as { v: string; km: number; kml: number; r: number }[]
  return (
    <>
      <div className="box"><b>Registrar abastecimento</b>
        <div className="row"><select value={f.viatura_id} onChange={e => setF({ ...f, viatura_id: +e.target.value })}><option value={0}>Viatura…</option>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select>
          <input type="number" placeholder="Litros" value={f.litros || ''} onChange={e => setF({ ...f, litros: +e.target.value })} style={{ width: 90 }} />
          <input type="number" placeholder="Valor R$" value={f.valor || ''} onChange={e => setF({ ...f, valor: +e.target.value })} style={{ width: 100 }} />
          <input type="number" placeholder="Km no painel" value={f.km || ''} onChange={e => setF({ ...f, km: +e.target.value })} style={{ width: 120 }} />
          <button className="p" onClick={salvar}>Salvar</button></div>{msg && <p>{msg}</p>}
        <p className="nota">Com dois abastecimentos da mesma viatura, o sistema calcula o consumo.</p></div>
      {consumo.length > 0 && <table><thead><tr><th>Viatura</th><th>Km rodados</th><th>Consumo</th><th>Gasto</th></tr></thead><tbody>{consumo.map(c => <tr key={c.v}><td>{c.v}</td><td>{c.km}</td><td>{c.kml.toFixed(1)} km/l</td><td>R$ {c.r.toFixed(2)}</td></tr>)}</tbody></table>}
      <table><thead><tr><th>Data</th><th>Viatura</th><th>Litros</th><th>Valor</th><th>Km</th><th>R$/litro</th><th>Por</th></tr></thead>
        <tbody>{lista.map(a => <tr key={a.id}><td>{new Date(a.feito_em).toLocaleString('pt-BR')}</td><td>{pref(a.viatura_id)}</td><td>{a.litros}</td><td>R$ {Number(a.valor).toFixed(2)}</td><td>{a.km}</td><td>{(a.valor / a.litros).toFixed(2)}</td><td>{a.perfis?.nome}</td></tr>)}</tbody></table>
    </>)
}
