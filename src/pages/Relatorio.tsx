import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Alerta, Viatura } from '../lib/tipos'
import { STATUS } from '../lib/util'

export default function Relatorio() {
  const hoje = new Date(), ini = new Date(hoje.getFullYear(), hoje.getMonth(), 1)
  const [mes, setMes] = useState(ini.toISOString().slice(0, 7))
  const [d, setD] = useState<{ vs: Viatura[]; al: Alerta[]; chk: { viatura_id: number; checklist_respostas: { ok: boolean }[] }[]; os: { custo: number }[]; ab: { valor: number; litros: number }[] }>({ vs: [], al: [], chk: [], os: [], ab: [] })
  useEffect(() => {
    const ini = (n: number) => new Date(+mes.slice(0, 4), +mes.slice(5, 7) - 1 + n, 1).toISOString() // meia-noite daqui, não a do servidor
    const a = ini(0), b = ini(1)
    Promise.all([
      supabase.from('viaturas').select('*').order('prefixo'), supabase.from('v_alertas').select('*').order('nivel', { ascending: false }),
      supabase.from('checklists').select('viatura_id, checklist_respostas(ok)').gte('feito_em', a).lt('feito_em', b),
      supabase.from('ordens_servico').select('custo').gte('aberta_em', a).lt('aberta_em', b),
      supabase.from('abastecimentos').select('valor,litros').gte('feito_em', a).lt('feito_em', b),
    ]).then(([v, al, c, o, ab]) => setD({ vs: v.data ?? [], al: al.data ?? [], chk: (c.data as typeof d.chk) ?? [], os: o.data ?? [], ab: ab.data ?? [] }))
  }, [mes])
  const op = d.vs.filter(v => v.status === 'operando').length, comFalta = d.chk.filter(c => c.checklist_respostas.some(r => !r.ok)).length
  const custo = d.os.reduce((s, o) => s + Number(o.custo), 0), comb = d.ab.reduce((s, a) => s + Number(a.valor), 0)
  return (
    <div className="box">
      <div className="row noprint">Mês: <input type="month" value={mes} onChange={e => setMes(e.target.value)} /> <button className="p" onClick={() => window.print()}>Salvar como PDF / Imprimir</button></div>
      <h2>Relatório da frota · {new Date(mes + '-02').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</h2>
      <p className="nota">Primer Vida · gerado em {hoje.toLocaleString('pt-BR')}</p>
      <div className="cards">
        <div className="card"><b>{op}/{d.vs.length}</b>Disponíveis hoje</div><div className="card"><b>{d.chk.length}</b>Checklists no mês</div>
        <div className="card"><b>{comFalta}</b>Com itens faltando</div><div className="card"><b>R$ {custo.toLocaleString('pt-BR')}</b>Manutenção</div>
        <div className="card"><b>R$ {comb.toLocaleString('pt-BR')}</b>Combustível</div></div>
      <h3>Situação por viatura</h3>
      <table><thead><tr><th>Viatura</th><th>Status</th><th>Km</th><th>Checklists no mês</th></tr></thead>
        <tbody>{d.vs.map(v => <tr key={v.id}><td>{v.prefixo}</td><td>{STATUS[v.status]}</td><td>{v.km_atual.toLocaleString('pt-BR')}</td><td>{d.chk.filter(c => c.viatura_id === v.id).length}</td></tr>)}</tbody></table>
      <h3>Pendências atuais</h3><ul>{d.al.slice(0, 15).map((a, i) => <li key={i}>{a.prefixo}: {a.texto}</li>)}</ul>
    </div>)
}
