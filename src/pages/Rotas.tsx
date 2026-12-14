import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useViaturas } from '../lib/dados'
import { fmtData } from '../lib/util'
import { Tag } from '../components/Tag'

type Rota = { id: number; viatura_id: number; trajeto: string; data: string; km_planejado: number | null; min_planejado: number | null; km_realizado: number | null; min_realizado: number | null }
const pct = (p: number | null, r: number | null) => p && r != null ? Math.round((r - p) / p * 100) : 0

export default function Rotas() {
  const { vs, pref } = useViaturas(true)
  const [rotas, setRotas] = useState<Rota[]>([]), [n, setN] = useState({ viatura_id: 0, trajeto: '', km_planejado: 0, min_planejado: 0 }), [real, setReal] = useState<Record<number, { km: number; min: number }>>({}), [msg, setMsg] = useState('')
  const carregar = () => supabase.from('rotas').select('*').order('data', { ascending: false }).order('id', { ascending: false }).limit(200).then(r => setRotas(r.data ?? []))
  useEffect(() => { carregar() }, [])
  async function planejar() { if (!n.viatura_id || !n.trajeto) return setMsg('Escolha a viatura e o trajeto.'); const { error } = await supabase.from('rotas').insert(n); setMsg(error?.message ?? ''); setN({ ...n, trajeto: '' }); carregar() }
  async function lancar(id: number) { const r = real[id]; if (!r?.km || !r?.min) return setMsg('Preencha km e minutos realizados.'); await supabase.from('rotas').update({ km_realizado: r.km, min_realizado: r.min }).eq('id', id); carregar() }
  return (
    <>
      <div className="box"><b>Planejar rota</b>
        <div className="row"><select value={n.viatura_id} onChange={e => setN({ ...n, viatura_id: +e.target.value })}><option value={0}>Viatura…</option>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select>
          <input placeholder="Trajeto (origem → destino)" value={n.trajeto} onChange={e => setN({ ...n, trajeto: e.target.value })} style={{ flex: 1 }} />
          <input type="number" placeholder="Km planejado" value={n.km_planejado || ''} onChange={e => setN({ ...n, km_planejado: +e.target.value })} style={{ width: 120 }} />
          <input type="number" placeholder="Min planejado" value={n.min_planejado || ''} onChange={e => setN({ ...n, min_planejado: +e.target.value })} style={{ width: 120 }} />
          <button className="p" onClick={planejar}>Planejar</button></div>{msg && <p className="erro">{msg}</p>}</div>
      <table><thead><tr><th>Data</th><th>Viatura</th><th>Trajeto</th><th>Km plan.</th><th>Km real.</th><th>Min plan.</th><th>Min real.</th><th>Desvio</th></tr></thead>
        <tbody>{rotas.map(r => { const d = pct(r.km_planejado, r.km_realizado), t = pct(r.min_planejado, r.min_realizado), m = Math.max(d, t); return (
          <tr key={r.id}><td>{fmtData(r.data)}</td><td>{pref(r.viatura_id)}</td><td>{r.trajeto}</td><td>{r.km_planejado}</td>
            <td>{r.km_realizado ?? <input type="number" style={{ width: 70 }} onChange={e => setReal({ ...real, [r.id]: { ...real[r.id], km: +e.target.value } })} />}</td><td>{r.min_planejado}</td>
            <td>{r.min_realizado ?? <><input type="number" style={{ width: 70 }} onChange={e => setReal({ ...real, [r.id]: { ...real[r.id], min: +e.target.value } })} /> <button className="p s" onClick={() => lancar(r.id)}>Lançar</button></>}</td>
            <td>{r.km_realizado == null ? <Tag cor="bx">aguardando</Tag> : <Tag cor={m > 20 ? 'al' : m > 10 ? 'wn' : 'ok'}>km {d > 0 ? '+' : ''}{d}% · tempo {t > 0 ? '+' : ''}{t}%</Tag>}</td></tr>) })}</tbody></table>
      <p className="nota">Na versão 1 o realizado é lançado manualmente. Desvio acima de 20% fica em vermelho.</p>
    </>)
}
