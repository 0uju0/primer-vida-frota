import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Alerta, Local, Viatura } from '../lib/tipos'

export default function Painel() {
  const [vs, setVs] = useState<Viatura[]>([]), [locais, setLocais] = useState<Local[]>([]), [al, setAl] = useState<Alerta[]>([]), [osAbertas, setOs] = useState(0)
  useEffect(() => {
    supabase.from('viaturas').select('*').then(r => setVs(r.data ?? []))
    supabase.from('locais').select('*').then(r => setLocais(r.data ?? []))
    supabase.from('v_alertas').select('*').order('nivel', { ascending: false }).then(r => setAl(r.data ?? []))
    supabase.from('ordens_servico').select('id', { count: 'exact', head: true }).eq('status', 'aberta').then(r => setOs(r.count ?? 0))
  }, [])
  const op = vs.filter(v => v.status === 'operando'), pend = al.filter(a => a.origem === 'checklist').length
  const conf = op.length ? Math.round((op.length - pend) / op.length * 100) : 0
  return (
    <>
      <div className="cards">
        <div className="card"><b>{op.length}/{vs.length}</b>Viaturas operando</div>
        <div className="card"><b>{conf}%</b>Checklists do dia feitos</div>
        <div className="card"><b>{al.filter(a => a.nivel === 3).length}</b>Alertas críticos</div>
        <div className="card"><b>{osAbertas}</b>OS abertas</div>
        <div className="card"><b>{al.filter(a => a.origem === 'inventario' || a.origem === 'estoque').length}</b>Itens vencendo ou em falta</div>
      </div>
      <div className="box"><b>Disponibilidade da frota</b><div className="bar"><i style={{ width: `${vs.length ? op.length / vs.length * 100 : 0}%` }} /></div>
        <p className="nota">{vs.filter(v => v.status === 'oficina').length} em oficina, {vs.filter(v => v.status === 'baixada').length} baixadas.</p></div>
      <div className="box"><b>Onde estão as viaturas</b>
        <table><tbody>{locais.map(l => { const aqui = op.filter(v => v.local_id === l.id); return aqui.length ? <tr key={l.id}><td>{l.nome}</td><td>{aqui.map(v => v.prefixo).join(', ')}</td></tr> : null })}</tbody></table></div>
      <div className="box"><b>Alertas mais urgentes</b><ul>{al.slice(0, 8).map((a, i) => <li key={i}>{a.prefixo}: {a.texto}</li>)}</ul><Link to="/alertas">Ver todos</Link></div>
    </>
  )
}
