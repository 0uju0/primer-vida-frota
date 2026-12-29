import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Parceiro } from '../lib/tipos'
import { diasAte, fmtData, fmtReais } from '../lib/util'
import { Tag, TagPrazo } from '../components/Tag'
import Mapa from '../components/Mapa'

const CATS: Record<string, string> = { oficina: 'Oficina mecânica', eletrica: 'Elétrica', ar: 'Ar-condicionado', funilaria: 'Funilaria e pintura', pneus: 'Pneus', posto: 'Posto de combustível', guincho: 'Guincho', seguradora: 'Seguradora', remocao: 'Remoção terceirizada', equipamentos: 'Equipamentos médicos', cliente: 'Cliente ou hospital', outro: 'Outro' }
type Form = Omit<Parceiro, 'id'> & { id?: number }
const VAZIO: Form = { nome: '', categoria: 'oficina', contato_nome: '', telefone: '', email: '', endereco: '', cidade: '', lat: null, lng: null, contrato_vence: '', avaliacao: null, observacao: '', ativo: true }
type Servico = { parceiro_id: number; custo: number; aberta_em: string; concluida_em: string | null }

export default function Parceiros() {
  const [ps, setPs] = useState<Parceiro[]>([]), [os, setOs] = useState<Servico[]>([]), [form, setForm] = useState<Form | null>(null)
  const [cat, setCat] = useState(''), [ativo, setAtivo] = useState<number | null>(null), [inativos, setInativos] = useState(false), [msg, setMsg] = useState(''), [buscando, setBuscando] = useState(false)
  const carregar = () => Promise.all([
    supabase.from('parceiros').select('*').order('nome').then(r => { setPs((r.data as Parceiro[]) ?? []); if (r.error) setMsg(r.error.message) }),
    supabase.from('ordens_servico').select('parceiro_id,custo,aberta_em,concluida_em').not('parceiro_id', 'is', null).neq('status', 'cancelada').then(r => setOs((r.data as Servico[]) ?? []))])
  useEffect(() => { carregar() }, [])

  // Uma consulta por clique e o resultado fica salvo no cadastro, como pede a política do Nominatim.
  async function localizar() {
    if (!form?.endereco) return setMsg('Preencha o endereço para localizar.')
    setBuscando(true); setMsg('')
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ q: [form.endereco, form.cidade, 'Brasil'].filter(Boolean).join(', '), format: 'jsonv2', limit: '1', countrycodes: 'br' }))
      if (!r.ok) throw new Error()
      const [p] = await r.json()
      if (p) { setForm(f => f && { ...f, lat: +p.lat, lng: +p.lon }); setMsg('Confira o pino e arraste se precisar.') } else setMsg('Endereço não encontrado. Clique no mapa para marcar o lugar.')
    } catch { setMsg('A busca de endereço não respondeu. Clique no mapa para marcar o lugar.') } finally { setBuscando(false) }
  }
  async function salvar() {
    if (!form) return
    if (!form.nome.trim()) return setMsg('Preencha o nome da empresa.')
    const linha = { nome: form.nome.trim(), categoria: form.categoria, contato_nome: form.contato_nome || null, telefone: form.telefone || null, email: form.email || null, endereco: form.endereco || null, cidade: form.cidade || null, lat: form.lat, lng: form.lng, contrato_vence: form.contrato_vence || null, avaliacao: form.avaliacao, observacao: form.observacao || null, ativo: form.ativo }
    const { error } = form.id ? await supabase.from('parceiros').update(linha).eq('id', form.id) : await supabase.from('parceiros').insert(linha)
    if (error) return setMsg('Não foi salvo: ' + error.message)
    setForm(null); setMsg('Parceiro salvo.'); carregar()
  }
  const texto = (k: 'nome' | 'contato_nome' | 'telefone' | 'email' | 'endereco' | 'cidade', nome: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => <label className="campo">{nome}<input {...extra} value={form?.[k] ?? ''} onChange={e => setForm(f => f && { ...f, [k]: e.target.value })} /></label>

  if (form) return (
    <div className="box"><b>{form.id ? 'Editar parceiro' : 'Novo parceiro'}</b>
      <div className="campos">
        {texto('nome', 'Nome da empresa')}
        <label className="campo">Tipo<select value={form.categoria} onChange={e => setForm({ ...form, categoria: e.target.value })}>{Object.entries(CATS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        {texto('contato_nome', 'Pessoa de contato')}{texto('telefone', 'Telefone', { type: 'tel' })}{texto('email', 'E-mail', { type: 'email' })}
        <label className="campo">Contrato vence em<input type="date" value={form.contrato_vence ?? ''} onChange={e => setForm({ ...form, contrato_vence: e.target.value })} /></label>
        <label className="campo">Avaliação<select value={form.avaliacao ?? ''} onChange={e => setForm({ ...form, avaliacao: e.target.value ? +e.target.value : null })}><option value="">Sem avaliação</option>{[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} de 5</option>)}</select></label>
        <label className="campo dupla">Observações<textarea rows={2} placeholder="Horário, prazo combinado, forma de pagamento" value={form.observacao ?? ''} onChange={e => setForm({ ...form, observacao: e.target.value })} /></label>
        {texto('endereco', 'Endereço (rua e número)')}{texto('cidade', 'Cidade')}
      </div>
      <div className="row"><button className="p g" disabled={buscando} onClick={localizar}>{buscando ? 'Procurando…' : 'Localizar no mapa'}</button><span className="nota">Ou clique no mapa para marcar o lugar.</span></div>
      <Mapa pontos={[]} editar={form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : null} aoMover={(lat, lng) => setForm(f => f && { ...f, lat, lng })} />
      <label className="marcar"><input type="checkbox" checked={form.ativo} onChange={e => setForm({ ...form, ativo: e.target.checked })} /> Parceria ativa</label>
      {msg && <p role="status">{msg}</p>}
      <div className="row"><button className="p" onClick={salvar}>Salvar parceiro</button><button className="p g" onClick={() => { setForm(null); setMsg('') }}>Voltar sem salvar</button></div>
    </div>)

  const lista = ps.filter(p => (inativos || p.ativo) && (!cat || p.categoria === cat))
  const pontos = lista.filter(p => p.lat != null && p.lng != null).map(p => ({ id: p.id, nome: p.nome, lat: p.lat!, lng: p.lng! }))
  const resumo = (id: number) => {
    const l = os.filter(o => o.parceiro_id === id); if (!l.length) return 'Nenhum serviço registrado'
    const f = l.filter(o => o.concluida_em), media = f.length ? f.reduce((s, o) => s + (new Date(o.concluida_em!).getTime() - new Date(o.aberta_em).getTime()) / 86400000, 0) / f.length : null
    return `${l.length} ${l.length === 1 ? 'serviço' : 'serviços'}, ${fmtReais(l.reduce((s, o) => s + Number(o.custo), 0))}` + (media != null ? `, ${media.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dias em média` : '')
  }
  return (
    <>
      <div className="row barra"><select aria-label="Tipo de parceiro" value={cat} onChange={e => setCat(e.target.value)}><option value="">Todos os tipos</option>{Object.entries(CATS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <label className="marcar"><input type="checkbox" checked={inativos} onChange={e => setInativos(e.target.checked)} /> mostrar inativos</label>
        <button className="p" onClick={() => { setMsg(''); setForm({ ...VAZIO }) }}>Novo parceiro</button></div>
      {msg && <p role="status">{msg}</p>}
      <div className="com-mapa">
        <div>{lista.length ? <ul className="parceiros">{lista.map(p => <li key={p.id} className={p.id === ativo ? 'ativo' : ''}>
          <h3>{p.nome}</h3><p>{CATS[p.categoria] ?? p.categoria}{p.avaliacao && `, nota ${p.avaliacao} de 5`} {!p.ativo && <Tag cor="bx">Inativo</Tag>}</p>
          {(p.contato_nome || p.telefone) && <p>{p.contato_nome} {p.telefone && <a href={'tel:' + p.telefone.replace(/[^\d+]/g, '')}>{p.telefone}</a>}</p>}
          {(p.endereco || p.cidade) && <p>{[p.endereco, p.cidade].filter(Boolean).join(', ')}</p>}
          {p.contrato_vence && <p>Contrato até {fmtData(p.contrato_vence)} <TagPrazo dias={diasAte(p.contrato_vence)} /></p>}
          <p className="nota">{resumo(p.id)}</p>
          <div className="row">{p.lat != null && <><button className="p s g" onClick={() => setAtivo(p.id)}>Ver no mapa</button><a className="p s g" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}>Traçar rota</a></>}<button className="p s g" onClick={() => { setMsg(''); setForm({ ...p }) }}>Editar</button></div></li>)}</ul>
          : <div className="box">{ps.length ? 'Nenhum parceiro neste filtro.' : 'Nenhum parceiro ainda. Comece pelas oficinas que já atendem a frota.'}</div>}</div>
        <Mapa pontos={pontos} ativo={ativo} aoEscolher={setAtivo} />
      </div>
    </>)
}
