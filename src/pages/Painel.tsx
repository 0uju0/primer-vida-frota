import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Alerta, Viatura } from '../lib/tipos'
import { agrupar } from '../lib/alertas'
import { STATUS, STATUS_COR } from '../lib/util'
import { Tag } from '../components/Tag'
import ProximosDias from '../components/ProximosDias'

type Local = { id: number; nome: string }

export default function Painel() {
  const nav = useNavigate()
  const [vs, setVs] = useState<Viatura[]>([]), [locais, setLocais] = useState<Local[]>([]), [al, setAl] = useState<Alerta[]>([]), [osAbertas, setOs] = useState(0), [pronto, setPronto] = useState(false)
  useEffect(() => {
    Promise.all([
      supabase.from('viaturas').select('*').order('prefixo').then(r => setVs(r.data ?? [])),
      supabase.from('locais').select('id,nome').then(r => setLocais(r.data ?? [])),
      supabase.from('v_alertas').select('*').order('nivel', { ascending: false }).then(r => setAl(r.data ?? [])),
      supabase.from('ordens_servico').select('id', { count: 'exact', head: true }).eq('status', 'aberta').then(r => setOs(r.count ?? 0)),
    ]).then(() => setPronto(true))
  }, [])
  if (!pronto) return <p className="nota">Carregando…</p>
  if (!vs.length) return (
    <div className="box"><b>Vamos começar</b>
      <p>Ainda não há viaturas cadastradas. O primeiro passo é cadastrar a frota e os locais onde as viaturas ficam.</p>
      <Link className="p" to="/frota" style={{ display: 'inline-block', textDecoration: 'none', padding: '10px 18px', borderRadius: 99, background: 'var(--c)', color: '#fff', fontWeight: 700 }}>Cadastrar viaturas</Link></div>)

  const op = vs.filter(v => v.status === 'operando'), oficina = vs.filter(v => v.status === 'oficina').length, baixadas = vs.filter(v => v.status === 'baixada').length
  const crit = al.filter(a => a.nivel === 3), grupos = agrupar(al)
  const pend = al.filter(a => a.origem === 'checklist').length, conf = op.length ? Math.round((op.length - pend) / op.length * 100) : 0
  const itens = al.filter(a => a.origem === 'inventario' || a.origem === 'estoque').length
  const complemento = [oficina ? `${oficina} em oficina` : '', baixadas ? `${baixadas} ${baixadas === 1 ? 'baixada' : 'baixadas'}` : ''].filter(Boolean).join(' e ')
  const urgentes = grupos.filter(a => a.nivel === 3)
  const comProblema = (v: Viatura) => crit.some(a => a.prefixo === v.prefixo)
  const local = (v: Viatura) => locais.find(l => l.id === v.local_id)?.nome ?? (v.tipo === 'uti' ? 'UTI móvel' : 'Básica')
  return (
    <>
      <section className="sit"><h2>{op.length} de {vs.length} viaturas operando</h2><p>{complemento ? complemento + '.' : 'Nenhuma viatura parada.'}</p></section>
      <div className={'box urg' + (crit.length ? '' : ' calmo')}>
        <b>{crit.length ? (crit.length === 1 ? '1 coisa pede ação hoje' : `${crit.length} coisas pedem ação hoje`) : 'Nada urgente hoje'}</b>
        {crit.length ? <>
          <ul className="alr">{urgentes.slice(0, 4).map((a, i) => <li key={i} className="g3"><b>{a.prefixo}</b> {a.texto}</li>)}</ul>
          <button className="p s" onClick={() => nav('/alertas')}>{urgentes.length > 4 ? `Ver os ${urgentes.length} alertas críticos` : 'Ver todos os alertas'}</button></>
          : <p className="nota">Documentos, validades e revisões estão sob controle.</p>}
      </div>
      <ProximosDias />
      <h3>Frota agora</h3>
      <div className="patio">{vs.map(v => (
        <button key={v.id} className={`vt v-${v.status === 'operando' ? 'ok' : v.status === 'oficina' ? 'of' : 'bx'}`} onClick={() => nav('/viatura/' + v.id)} aria-label={`${v.prefixo}, ${STATUS[v.status]}`}>
          <span className="pl">{v.prefixo}</span>
          <span className="st">{v.status === 'operando' ? (comProblema(v) ? <Tag cor="al">Atenção</Tag> : <Tag cor="ok">Operando</Tag>) : <Tag cor={STATUS_COR[v.status]}>{STATUS[v.status]}</Tag>}</span>
          <small>{v.status === 'operando' ? local(v) : v.tipo === 'uti' ? 'UTI móvel' : 'Básica'}</small>
        </button>))}</div>
      <p className="resumo"><b>{conf}%</b> dos checklists de hoje feitos &nbsp; <b>{osAbertas}</b> {osAbertas === 1 ? 'ordem de serviço aberta' : 'ordens de serviço abertas'} &nbsp; <b>{itens}</b> {itens === 1 ? 'item' : 'itens'} de materiais vencendo ou em falta</p>
    </>
  )
}
