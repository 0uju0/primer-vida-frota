import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { Documento, Local, Viatura } from '../lib/tipos'
import { diasAte, STATUS } from '../lib/util'
import { TagPrazo } from '../components/Tag'

const DOCS = ['CRLV', 'Seguro', 'Vistoria', 'Extintor']

export default function Frota() {
  const [vs, setVs] = useState<Viatura[]>([]), [docs, setDocs] = useState<Documento[]>([]), [locais, setLocais] = useState<Local[]>([])
  const [nova, setNova] = useState({ prefixo: '', placa: '', tipo: 'basica', km_atual: 0 })
  const [novoLocal, setNovoLocal] = useState({ nome: '', tipo: 'base' })
  const [erro, setErro] = useState('')

  async function carregar() {
    const [a, b, c] = await Promise.all([
      supabase.from('viaturas').select('*').order('prefixo'),
      supabase.from('documentos').select('*'),
      supabase.from('locais').select('*').order('nome'),
    ])
    setVs(a.data ?? []); setDocs(b.data ?? []); setLocais(c.data ?? [])
  }
  useEffect(() => { carregar() }, [])

  async function rodar(p: PromiseLike<{ error: { message: string } | null }>) { const { error } = await p; setErro(error ? error.message : ''); carregar() }
  const atualizar = (id: number, campos: Partial<Viatura>) => rodar(supabase.from('viaturas').update(campos).eq('id', id))
  const salvarDoc = (viatura_id: number, tipo: string, vencimento: string) =>
    vencimento && rodar(supabase.from('documentos').upsert({ viatura_id, tipo, vencimento }, { onConflict: 'viatura_id,tipo' }))

  return (
    <>
      <details className="box novo" open={!vs.length}><summary>Cadastrar viatura ou local</summary>
        <b>Nova viatura</b>
        <div className="row">
          <input placeholder="Prefixo (AMB-01)" value={nova.prefixo} onChange={e => setNova({ ...nova, prefixo: e.target.value })} />
          <input placeholder="Placa" value={nova.placa} onChange={e => setNova({ ...nova, placa: e.target.value })} />
          <select value={nova.tipo} onChange={e => setNova({ ...nova, tipo: e.target.value })}><option value="basica">Básica</option><option value="uti">UTI móvel</option></select>
          <input type="number" placeholder="Km" value={nova.km_atual || ''} onChange={e => setNova({ ...nova, km_atual: +e.target.value })} />
          <button className="p" onClick={() => nova.prefixo && rodar(supabase.from('viaturas').insert({ ...nova, placa: nova.placa || null })).then(() => setNova({ prefixo: '', placa: '', tipo: 'basica', km_atual: 0 }))}>Cadastrar</button>
        </div>
        <b>Novo local</b>
        <div className="row">
          <input placeholder="Nome (Base Vitória, Posto fixo Cliente A…)" value={novoLocal.nome} onChange={e => setNovoLocal({ ...novoLocal, nome: e.target.value })} />
          <select value={novoLocal.tipo} onChange={e => setNovoLocal({ ...novoLocal, tipo: e.target.value })}><option value="base">Base</option><option value="posto_fixo">Posto fixo</option><option value="evento">Evento</option></select>
          <button className="p" onClick={() => novoLocal.nome && rodar(supabase.from('locais').insert(novoLocal)).then(() => setNovoLocal({ nome: '', tipo: 'base' }))}>Adicionar</button>
        </div>
        {erro && <p className="erro">{erro}</p>}
      </details>
      <div className="box" style={{ padding: 0, overflow: 'hidden' }}><div className="rolar"><table>
        <thead><tr><th>Viatura</th><th>Tipo</th><th>Situação</th><th>Onde está</th><th>Km</th><th>Documentos</th></tr></thead>
        <tbody>{vs.map(v => (
          <tr key={v.id}>
            <td><Link to={`/viatura/${v.id}`}>{v.prefixo}</Link><br /><span className="nota">{v.placa}</span></td>
            <td>{v.tipo === 'uti' ? 'UTI móvel' : 'Básica'}</td>
            <td><select value={v.status} onChange={e => atualizar(v.id, { status: e.target.value as Viatura['status'] })}>{Object.entries(STATUS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></td>
            <td><select value={v.local_id ?? ''} onChange={e => atualizar(v.id, { local_id: e.target.value ? +e.target.value : null })}><option value="">—</option>{locais.map(l => <option key={l.id} value={l.id}>{l.nome}</option>)}</select></td>
            <td><input type="number" defaultValue={v.km_atual} aria-label={`Km de ${v.prefixo}`} onBlur={e => +e.target.value !== v.km_atual && atualizar(v.id, { km_atual: +e.target.value })} /></td>
            <td>{(() => {
              const meus = DOCS.map(t => ({ t, d: docs.find(x => x.viatura_id === v.id && x.tipo === t) }))
              const prox = meus.filter(m => m.d).sort((x, y) => (diasAte(x.d!.vencimento) ?? 0) - (diasAte(y.d!.vencimento) ?? 0))[0]
              return <details className="docs"><summary>{prox ? <>{prox.t}: <TagPrazo dias={diasAte(prox.d!.vencimento)} /></> : 'Sem documentos'}<span className="mais">editar</span></summary>
                <div className="docgrid">{meus.map(({ t, d }) => <label key={t}>{t}<input type="date" defaultValue={d?.vencimento ?? ''} onBlur={e => e.target.value !== (d?.vencimento ?? '') && salvarDoc(v.id, t, e.target.value)} />{d && <TagPrazo dias={diasAte(d.vencimento)} />}</label>)}</div></details>
            })()}</td>
          </tr>))}</tbody>
      </table></div></div>
      {!vs.length && <p className="nota">Nenhuma viatura cadastrada ainda.</p>}
      <p className="nota">O documento que aparece na linha é o próximo a vencer. Avisos aos 90, 60, 30 e 7 dias.</p>
    </>
  )
}
