import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Avaria, OS, Viatura } from '../lib/tipos'
import { diasAte, fmtData, fmtNum, STATUS, STATUS_COR } from '../lib/util'
import { Tag } from '../components/Tag'

export default function Manutencao() {
  const [vs, setVs] = useState<Viatura[]>([]), [os, setOs] = useState<OS[]>([]), [av, setAv] = useState<Avaria[]>([])
  const [nova, setNova] = useState({ viatura_id: 0, tipo: 'preventiva', descricao: '', retorno_previsto: '', custo: 0, oficina: true }), [erro, setErro] = useState('')
  async function carregar() {
    const [a, b, c] = await Promise.all([supabase.from('viaturas').select('*').order('prefixo'), supabase.from('ordens_servico').select('*').order('aberta_em', { ascending: false }), supabase.from('avarias').select('*, perfis(nome)').order('criado_em', { ascending: false })])
    setVs(a.data ?? []); setOs(b.data ?? []); setAv((c.data as Avaria[]) ?? [])
  }
  useEffect(() => { carregar() }, [])
  const pref = (id: number) => vs.find(v => v.id === id)?.prefixo ?? '?'

  async function abrir(dados: Partial<OS>, oficina: boolean) {
    const { error } = await supabase.from('ordens_servico').insert(dados)
    if (error) return setErro(error.message)
    if (oficina && dados.viatura_id) await supabase.from('viaturas').update({ status: 'oficina' }).eq('id', dados.viatura_id)
    setErro(''); carregar()
  }
  async function concluir(o: OS) {
    await supabase.from('ordens_servico').update({ status: 'concluida', concluida_em: new Date().toISOString() }).eq('id', o.id)
    const v = vs.find(x => x.id === o.viatura_id)
    const campos: Partial<Viatura> = v?.status === 'oficina' ? { status: 'operando' } : {}
    if (o.tipo === 'preventiva' && v) { campos.revisao_km = v.km_atual + 10000; const d = new Date(); d.setMonth(d.getMonth() + 6); campos.revisao_data = d.toISOString().slice(0, 10) }
    if (Object.keys(campos).length) await supabase.from('viaturas').update(campos).eq('id', o.viatura_id)
    carregar()
  }
  async function avariaVirarOS(a: Avaria) {
    const prev = new Date(); prev.setDate(prev.getDate() + 3)
    await abrir({ viatura_id: a.viatura_id, tipo: 'corretiva', descricao: a.descricao, avaria_id: a.id, retorno_previsto: prev.toISOString().slice(0, 10) }, a.impede_uso)
    await supabase.from('avarias').update({ status: 'virou_os' }).eq('id', a.id); carregar()
  }
  return (
    <>
      <div className="box"><b>Nova ordem de serviço</b>
        <div className="row">
          <select value={nova.viatura_id} onChange={e => setNova({ ...nova, viatura_id: +e.target.value })}><option value={0}>Viatura…</option>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select>
          <select value={nova.tipo} onChange={e => setNova({ ...nova, tipo: e.target.value })}><option value="preventiva">Preventiva</option><option value="corretiva">Corretiva</option></select>
          <input placeholder="Descrição" value={nova.descricao} onChange={e => setNova({ ...nova, descricao: e.target.value })} style={{ flex: 1 }} />
          <label>Retorno <input type="date" value={nova.retorno_previsto} onChange={e => setNova({ ...nova, retorno_previsto: e.target.value })} /></label>
          <input type="number" placeholder="Custo R$" value={nova.custo || ''} onChange={e => setNova({ ...nova, custo: +e.target.value })} style={{ width: 100 }} />
          <label><input type="checkbox" checked={nova.oficina} onChange={e => setNova({ ...nova, oficina: e.target.checked })} /> enviar para oficina</label>
          <button className="p" onClick={() => { if (!nova.viatura_id || !nova.descricao) return setErro('Escolha a viatura e descreva o serviço.'); const { oficina, ...d } = nova; abrir({ ...d, tipo: d.tipo as OS['tipo'], retorno_previsto: d.retorno_previsto || null }, oficina); setNova({ ...nova, descricao: '', custo: 0 }) }}>Abrir OS</button>
        </div>{erro && <p className="erro">{erro}</p>}
      </div>
      <table>
        <thead><tr><th>OS</th><th>Viatura</th><th>Tipo</th><th>Descrição</th><th>Aberta</th><th>Retorno previsto</th><th>Custo</th><th>Situação</th></tr></thead>
        <tbody>{os.map(o => (
          <tr key={o.id}><td>{o.id}</td><td>{pref(o.viatura_id)}</td><td>{o.tipo}</td><td>{o.descricao}</td><td>{fmtData(o.aberta_em.slice(0, 10))}</td>
            <td>{fmtData(o.retorno_previsto)} {o.status === 'aberta' && (diasAte(o.retorno_previsto) ?? 0) < 0 && <Tag cor="al">atrasada</Tag>}</td>
            <td>R$ {fmtNum(o.custo)}</td><td>{o.status === 'aberta' ? <button className="p s" onClick={() => concluir(o)}>Concluir e liberar</button> : <Tag cor="ok">{o.status}</Tag>}</td></tr>))}</tbody>
      </table>
      <div className="box"><b>Avarias informadas pelos motoristas</b>
        {av.length ? <table><thead><tr><th>Data</th><th>Viatura</th><th>Motorista</th><th>Descrição</th><th></th></tr></thead>
          <tbody>{av.map(a => <tr key={a.id}><td>{new Date(a.criado_em).toLocaleString('pt-BR')}</td><td>{pref(a.viatura_id)}</td><td>{a.perfis?.nome ?? '—'}</td>
            <td>{a.descricao} {a.impede_uso && <Tag cor="al">impede uso</Tag>}</td><td>{a.status === 'aberta' ? <button className="p s" onClick={() => avariaVirarOS(a)}>Gerar OS</button> : a.status}</td></tr>)}</tbody></table>
          : <p className="nota">Nenhuma avaria registrada.</p>}
      </div>
      <table>
        <thead><tr><th>Viatura</th><th>Situação</th><th>Km</th><th>Revisão por km</th><th>Revisão por data</th></tr></thead>
        <tbody>{vs.map(v => { const fk = v.revisao_km != null ? v.revisao_km - v.km_atual : null, fd = diasAte(v.revisao_data); return (
          <tr key={v.id}><td>{v.prefixo}</td><td><Tag cor={STATUS_COR[v.status]}>{STATUS[v.status]}</Tag></td><td>{fmtNum(v.km_atual)}</td>
            <td>{fmtNum(v.revisao_km)} {fk != null && fk <= 1500 && <Tag cor="wn">faltam {fk} km</Tag>}</td>
            <td>{fmtData(v.revisao_data)} {fd != null && fd <= 15 && <Tag cor="wn">em {fd} dias</Tag>}</td></tr>) })}</tbody>
      </table>
    </>
  )
}
