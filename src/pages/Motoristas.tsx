import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { diasAte, fmtData } from '../lib/util'
import { TagPrazo } from '../components/Tag'

type M = { id: string; nome: string; ativo: boolean; telefone: string | null; cnh_categoria: string | null; vinculo: string | null; observacao: string | null }
type D = { id: number; motorista_id: string; tipo: string; vencimento: string; observacao: string | null }
// Tipos sugeridos; a carga horária e a validade de cada curso variam conforme a norma e o contratante: o gestor informa o vencimento.
const TIPOS = ['CNH', 'Curso de condutor de veículo de emergência', 'Curso de atendimento pré-hospitalar', 'Suporte básico de vida (BLS)', 'Exame toxicológico', 'Exame médico (ASO)', 'Outro']
const VINCULOS: Record<string, string> = { clt: 'CLT', terceirizado: 'Terceirizado', autonomo: 'Autônomo' }

export default function Motoristas() {
  const [ms, setMs] = useState<M[]>([]), [ds, setDs] = useState<D[]>([]), [msg, setMsg] = useState('')
  const [novo, setNovo] = useState<Record<string, { tipo: string; vencimento: string }>>({})
  const carregar = async () => {
    const [a, b] = await Promise.all([
      supabase.from('perfis').select('id,nome,ativo,telefone,cnh_categoria,vinculo,observacao').eq('perfil', 'motorista').order('nome'),
      supabase.from('motorista_documentos').select('*').order('vencimento')])
    setMs((a.data as M[]) ?? []); setDs((b.data as D[]) ?? [])
  }
  useEffect(() => { carregar() }, [])
  const salvar = async (id: string, c: Partial<M>) => { const { error } = await supabase.from('perfis').update(c).eq('id', id); setMsg(error?.message ?? ''); carregar() }
  async function addDoc(id: string) {
    const n = novo[id]
    if (!n?.tipo || !n.vencimento) return setMsg('Escolha o documento e a data de vencimento.')
    const { error } = await supabase.from('motorista_documentos').insert({ motorista_id: id, tipo: n.tipo, vencimento: n.vencimento })
    if (error) return setMsg(error.message)
    setMsg(''); setNovo({ ...novo, [id]: { tipo: '', vencimento: '' } }); carregar()
  }
  const apagar = async (id: number) => { await supabase.from('motorista_documentos').delete().eq('id', id); carregar() }
  const pior = (id: string) => Math.min(...ds.filter(d => d.motorista_id === id).map(d => diasAte(d.vencimento) ?? 9999), 9999)

  return (
    <>
      <p className="nota">Para incluir alguém, cadastre a pessoa como motorista em Ajustes, Usuários. Só gestores veem estes dados. Os vencimentos aparecem em Alertas a partir de 90 dias antes e no Calendário.</p>
      {msg && <p className="erro">{msg}</p>}
      {ms.length === 0 && <div className="box">Nenhum motorista ainda. Cadastre em Ajustes, Usuários, com o perfil Motorista.</div>}
      {[...ms].sort((a, b) => pior(a.id) - pior(b.id)).map(m => {
        const meus = ds.filter(d => d.motorista_id === m.id), p = pior(m.id)
        return (
          <details key={m.id} className="grp" open={p <= 30}>
            <summary><b>{m.nome}</b> {!m.ativo && <span className="tag bx">inativo</span>}{' '}
              {meus.length === 0 ? <span className="tag wn">sem documentos</span> : <TagPrazo dias={p === 9999 ? null : p} />}</summary>
            <div className="campos">
              <label className="campo">Telefone<input defaultValue={m.telefone ?? ''} inputMode="tel" onBlur={e => e.target.value !== (m.telefone ?? '') && salvar(m.id, { telefone: e.target.value || null })} /></label>
              <label className="campo">Categoria da CNH<select defaultValue={m.cnh_categoria ?? ''} onChange={e => salvar(m.id, { cnh_categoria: e.target.value || null })}><option value="">—</option>{['B', 'C', 'D', 'E'].map(c => <option key={c}>{c}</option>)}</select></label>
              <label className="campo">Vínculo<select defaultValue={m.vinculo ?? ''} onChange={e => salvar(m.id, { vinculo: e.target.value || null })}><option value="">—</option>{Object.entries(VINCULOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            </div>
            <table><thead><tr><th>Documento ou curso</th><th>Vence em</th><th>Situação</th><th></th></tr></thead>
              <tbody>{meus.map(d => <tr key={d.id}><td>{d.tipo}</td><td>{fmtData(d.vencimento)}</td><td><TagPrazo dias={diasAte(d.vencimento)} /></td><td><button className="p s g" onClick={() => apagar(d.id)} aria-label="Remover">Remover</button></td></tr>)}</tbody></table>
            <div className="row">
              <select value={novo[m.id]?.tipo ?? ''} onChange={e => setNovo({ ...novo, [m.id]: { ...(novo[m.id] ?? { vencimento: '' }), tipo: e.target.value } })}><option value="">Documento ou curso…</option>{TIPOS.map(t => <option key={t}>{t}</option>)}</select>
              <input type="date" value={novo[m.id]?.vencimento ?? ''} onChange={e => setNovo({ ...novo, [m.id]: { ...(novo[m.id] ?? { tipo: '' }), vencimento: e.target.value } })} />
              <button className="p" onClick={() => addDoc(m.id)}>Adicionar</button>
            </div>
          </details>)
      })}
    </>)
}
