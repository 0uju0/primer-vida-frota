import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { OS } from '../lib/tipos'
import { fmtReais } from '../lib/util'
import { Tag } from './Tag'

type C = { id: number; fornecedor: string; valor: number; escolhida: boolean }
/** Regra da planilha de cotação da empresa: acima deste valor, três fornecedores. */
const LIMITE = 2000, MINIMO = 3

export default function Cotacoes({ os, prefixo, aoMudar, aoFechar }: { os: OS; prefixo: string; aoMudar: () => void; aoFechar: () => void }) {
  const [cs, setCs] = useState<C[]>([]), [n, setN] = useState({ fornecedor: '', valor: '' }), [msg, setMsg] = useState(''), [autorizada, setAutorizada] = useState(os.autorizada_em)
  const carregar = useCallback(() => supabase.from('os_cotacoes').select('*').eq('os_id', os.id).order('valor').then(r => setCs((r.data as C[]) ?? [])), [os.id])
  useEffect(() => { carregar() }, [carregar])
  async function adicionar() {
    if (!n.fornecedor.trim() || !+n.valor) return setMsg('Preencha fornecedor e valor.')
    const { error } = await supabase.from('os_cotacoes').insert({ os_id: os.id, fornecedor: n.fornecedor.trim(), valor: +n.valor })
    setMsg(error?.message ?? ''); if (!error) { setN({ fornecedor: '', valor: '' }); carregar() }
  }
  async function autorizar(c: C) {
    const { data: u } = await supabase.auth.getUser(), agora = new Date().toISOString()
    const a = await supabase.from('os_cotacoes').update({ escolhida: false }).eq('os_id', os.id)
    const b = a.error ? a : await supabase.from('os_cotacoes').update({ escolhida: true }).eq('id', c.id)
    const d = b.error ? b : await supabase.from('ordens_servico').update({ autorizada_por: u.user?.id, autorizada_em: agora }).eq('id', os.id)
    if (d.error) setMsg('Não foi autorizada: ' + d.error.message); else { setAutorizada(agora); setMsg(`Serviço autorizado com ${c.fornecedor}.`) }
    carregar(); aoMudar()
  }
  const faltam = cs.some(c => Number(c.valor) > LIMITE) && cs.length < MINIMO ? MINIMO - cs.length : 0
  return (
    <div className="box"><b>Cotações da OS {os.id}, {prefixo}</b><p>{os.descricao}</p>
      {cs.length > 0 && <table><thead><tr><th>Fornecedor</th><th>Valor</th><th></th></tr></thead><tbody>{cs.map(c => <tr key={c.id}><td>{c.fornecedor}</td><td>{fmtReais(c.valor)}</td><td>{c.escolhida ? <Tag cor="ok">Autorizada</Tag> : os.status === 'aberta' && <button className="p s g" onClick={() => autorizar(c)}>Autorizar esta</button>}</td></tr>)}</tbody></table>}
      {faltam > 0 && <p className="erro">Acima de {fmtReais(LIMITE)} a empresa pede {MINIMO} cotações: {faltam === 1 ? 'falta 1' : `faltam ${faltam}`}.</p>}
      {os.status === 'aberta' && <div className="campos"><label className="campo">Fornecedor<input value={n.fornecedor} onChange={e => setN({ ...n, fornecedor: e.target.value })} /></label><label className="campo">Valor (R$)<input type="number" inputMode="decimal" step="0.01" value={n.valor} onChange={e => setN({ ...n, valor: e.target.value })} /></label></div>}
      {msg && <p role="status">{msg}</p>}{autorizada && <p className="nota">Autorizada em {new Date(autorizada).toLocaleString('pt-BR')}.</p>}
      <div className="row">{os.status === 'aberta' && <button className="p" onClick={adicionar}>Adicionar cotação</button>}<button className="p g" onClick={aoFechar}>Fechar</button></div></div>)
}
