import { Suspense, lazy, useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { useMeuTurno, useViaturas } from '../lib/dados'
import { fmtNum, fmtReais, hoje, iso } from '../lib/util'

const ImportarPosto = lazy(() => import('../components/ImportarPosto'))
type Ab = { id: number; viatura_id: number; litros: number | null; valor: number; km: number | null; feito_em: string; posto: string | null; produto: string | null; motorista_nome: string | null; conferir: string | null; perfis: { nome: string } | null }

/** Km entre a primeira e a última leitura do mês, dividido pelo diesel colocado depois da primeira. */
function consumo(l: Ab[]) {
  const o = [...l].sort((a, b) => a.feito_em.localeCompare(b.feito_em)), i = o.findIndex(a => a.km != null), f = o.findLastIndex(a => a.km != null)
  if (i < 0 || f <= i) return null
  const km = o[f].km! - o[i].km!, litros = o.slice(i + 1, f + 1).reduce((s, a) => s + Number(a.litros ?? 0), 0)
  return km > 0 && litros > 0 ? { km, kml: km / litros } : null
}

export default function Abastecimento() {
  const { perfil } = useAuth(), gestor = perfil?.perfil === 'gestor'
  const { vs, pref, carregar: recarregarViaturas } = useViaturas(), { turno } = useMeuTurno()
  const [mes, setMes] = useState(iso(hoje()).slice(0, 7)), [lista, setLista] = useState<Ab[]>([]), [msg, setMsg] = useState(''), [importar, setImportar] = useState(false)
  const [f, setF] = useState({ viatura_id: 0, litros: '', valor: '', km: '', posto: '' })
  const carregar = useCallback(async () => {
    if (!mes) return
    const [a, m] = mes.split('-').map(Number)
    const { data, error } = await supabase.from('abastecimentos').select('*, perfis(nome)').gte('feito_em', new Date(a, m - 1, 1).toISOString()).lt('feito_em', new Date(a, m, 1).toISOString()).order('feito_em', { ascending: false }).limit(1000)
    setLista((data as Ab[]) ?? []); if (error) setMsg('Não foi possível carregar: ' + error.message)
  }, [mes])
  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { if (turno) setF(x => x.viatura_id ? x : { ...x, viatura_id: turno.viatura_id }) }, [turno])

  async function salvar() {
    if (!f.viatura_id || !+f.litros || !+f.valor || !+f.km) return setMsg('Preencha viatura, litros, valor e km.')
    const v = vs.find(x => x.id === f.viatura_id)
    if (v && +f.km < v.km_atual) return setMsg(`O km informado é menor que o último registrado (${fmtNum(v.km_atual)}). Confira o painel.`)
    if (v && v.km_atual && +f.km - v.km_atual > 1000 && !window.confirm(`São ${fmtNum(+f.km - v.km_atual)} km a mais que o último registro. O km está certo?`)) return
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase.from('abastecimentos').insert({ viatura_id: f.viatura_id, litros: +f.litros, valor: +f.valor, km: +f.km, posto: f.posto.trim() || null, feito_por: u.user?.id })
    setMsg(error ? 'Não foi salvo: ' + error.message : 'Abastecimento registrado.'); if (!error) { setF({ ...f, litros: '', valor: '', km: '' }); carregar(); recarregarViaturas() }
  }
  const corrigir = async (id: number, c: Partial<Pick<Ab, 'viatura_id' | 'conferir'>>) => { const { error } = await supabase.from('abastecimentos').update(c).eq('id', id); setMsg(error?.message ?? ''); carregar() }

  const conferir = lista.filter(a => a.conferir), total = lista.reduce((s, a) => s + Number(a.valor), 0), litros = lista.reduce((s, a) => s + Number(a.litros ?? 0), 0)
  const resumo = vs.map(v => { const l = lista.filter(a => a.viatura_id === v.id); return { v, l, c: consumo(l), gasto: l.reduce((s, a) => s + Number(a.valor), 0) } }).filter(r => r.l.length).sort((a, b) => b.gasto - a.gasto)
  const quando = (d: string) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  return (
    <>
      <details className="box novo" open={!gestor}><summary>Registrar abastecimento</summary>
        <div className="campos">
          <label className="campo">Viatura<select value={f.viatura_id} onChange={e => setF({ ...f, viatura_id: +e.target.value })}><option value={0}>Escolha…</option>{vs.filter(v => v.status === 'operando').map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select></label>
          <label className="campo">Km no painel<input type="number" inputMode="numeric" value={f.km} onChange={e => setF({ ...f, km: e.target.value })} /></label>
          <label className="campo">Litros<input type="number" inputMode="decimal" step="0.001" value={f.litros} onChange={e => setF({ ...f, litros: e.target.value })} /></label>
          <label className="campo">Valor total (R$)<input type="number" inputMode="decimal" step="0.01" value={f.valor} onChange={e => setF({ ...f, valor: e.target.value })} /></label>
          <label className="campo">Posto<input value={f.posto} onChange={e => setF({ ...f, posto: e.target.value })} /></label></div>
        <button className="p" onClick={salvar}>Salvar abastecimento</button></details>
      {msg && <p role="status">{msg}</p>}
      <div className="row barra"><label className="row">Mês <input type="month" value={mes} onChange={e => setMes(e.target.value)} /></label>{gestor && <button className="p g" onClick={() => setImportar(!importar)}>{importar ? 'Fechar importação' : 'Importar relatório do posto'}</button>}</div>
      {importar && <Suspense fallback={<p className="nota">Carregando…</p>}><ImportarPosto aoTerminar={() => { carregar(); recarregarViaturas() }} /></Suspense>}
      {!lista.length && <div className="box">Nenhum abastecimento neste mês.</div>}
      {gestor && lista.length > 0 && <>
        <p className="resumo"><b>{fmtReais(total)}</b> em combustível &nbsp; <b>{fmtNum(Math.round(litros))} L</b> de diesel &nbsp; <b>{lista.length}</b> abastecimentos</p>
        <table><thead><tr><th>Viatura</th><th>Gasto</th><th>Km no período</th><th>Consumo</th><th>Abastecimentos</th></tr></thead><tbody>{resumo.map(r => <tr key={r.v.id}><td>{r.v.prefixo}</td><td>{fmtReais(r.gasto)}</td><td>{r.c ? fmtNum(r.c.km) : '—'}</td><td>{r.c ? `${r.c.kml.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km/L` : '—'}</td><td>{r.l.length}</td></tr>)}</tbody></table>
        {conferir.length > 0 && <details className="box novo"><summary>{conferir.length} para conferir</summary><p className="nota">Confira com o comprovante antes de pagar a fatura.</p>
          <div className="rolar"><table><thead><tr><th>Data</th><th>Motivo</th><th>Motorista</th><th>Valor</th><th>Viatura</th><th></th></tr></thead><tbody>{conferir.map(a => <tr key={a.id}><td>{quando(a.feito_em)}</td><td>{a.conferir}</td><td>{a.motorista_nome ?? '—'}</td><td>{fmtReais(a.valor)}</td>
            <td><select aria-label="Viatura" value={a.viatura_id} onChange={e => corrigir(a.id, { viatura_id: +e.target.value })}>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select></td><td><button className="p s g" onClick={() => corrigir(a.id, { conferir: null })}>Conferido</button></td></tr>)}</tbody></table></div></details>}</>}
      {lista.length > 0 && <details className="box novo" open={!gestor}><summary>Todos os abastecimentos do mês</summary><div className="rolar"><table><thead><tr><th>Data</th><th>Viatura</th><th>Litros</th><th>Valor</th><th>Por litro</th><th>Km</th><th>Posto</th><th>Motorista</th></tr></thead>
        <tbody>{lista.map(a => <tr key={a.id}><td>{quando(a.feito_em)}</td><td>{pref(a.viatura_id)}</td><td>{fmtNum(a.litros)}</td><td>{fmtReais(a.valor)}</td><td>{a.litros && !/ARLA/.test(a.produto ?? '') ? fmtReais(a.valor / a.litros) : '—'}</td><td>{fmtNum(a.km)}</td><td>{a.posto ?? '—'}</td><td>{a.motorista_nome ?? a.perfis?.nome ?? '—'}</td></tr>)}</tbody></table></div></details>}
    </>)
}
