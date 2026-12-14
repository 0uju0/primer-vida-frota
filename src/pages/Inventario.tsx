import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { ItemInv, Viatura } from '../lib/tipos'
import { diasAte, fmtData } from '../lib/util'
import { Tag, TagPrazo } from '../components/Tag'

const vazio = { viatura_id: 0, item: '', lote: '', validade: '', quantidade: 0, minimo: 0 }

export default function Inventario() {
  const [vs, setVs] = useState<Viatura[]>([]), [itens, setItens] = useState<ItemInv[]>([]), [filtro, setFiltro] = useState(0)
  const [novo, setNovo] = useState(vazio), [erro, setErro] = useState('')
  async function carregar() {
    const [a, b] = await Promise.all([supabase.from('viaturas').select('*').neq('status', 'baixada').order('prefixo'), supabase.from('inventario_itens').select('*').order('validade', { nullsFirst: false })])
    setVs(a.data ?? []); setItens(b.data ?? [])
  }
  useEffect(() => { carregar() }, [])
  const pref = (id: number) => vs.find(v => v.id === id)?.prefixo ?? '?'

  async function mover(i: ItemInv, tipo: 'entrada' | 'saida' | 'transferencia', destino?: number) {
    setErro('')
    if (tipo !== 'entrada' && i.quantidade < 1) return setErro('Sem quantidade.')
    const r1 = await supabase.from('inventario_itens').update({ quantidade: i.quantidade + (tipo === 'entrada' ? 1 : -1) }).eq('id', i.id)
    if (r1.error) return setErro(r1.error.message)
    if (tipo === 'transferencia' && destino) {
      const alvo = itens.find(x => x.viatura_id === destino && x.item === i.item && x.lote === i.lote)
      const r2 = alvo ? await supabase.from('inventario_itens').update({ quantidade: alvo.quantidade + 1 }).eq('id', alvo.id)
        : await supabase.from('inventario_itens').insert({ viatura_id: destino, item: i.item, lote: i.lote, validade: i.validade, quantidade: 1, minimo: 0 })
      if (r2.error) setErro(r2.error.message)
    }
    await supabase.from('inventario_movimentos').insert({ item_id: i.id, tipo, quantidade: 1, destino_viatura_id: destino ?? null })
    carregar()
  }
  async function adicionar() {
    if (!novo.viatura_id || !novo.item) return setErro('Escolha a viatura e o item.')
    const { error } = await supabase.from('inventario_itens').insert({ ...novo, lote: novo.lote || null, validade: novo.validade || null })
    setErro(error?.message ?? ''); if (!error) setNovo({ ...vazio, viatura_id: novo.viatura_id }); carregar()
  }
  const lista = itens.filter(i => !filtro || i.viatura_id === filtro)
  return (
    <>
      <div className="box">
        <div className="row">Viatura: <select value={filtro} onChange={e => setFiltro(+e.target.value)}><option value={0}>Todas</option>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select></div>
        <b>Novo item</b>
        <div className="row">
          <select value={novo.viatura_id} onChange={e => setNovo({ ...novo, viatura_id: +e.target.value })}><option value={0}>Viatura…</option>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select>
          <input placeholder="Item" value={novo.item} onChange={e => setNovo({ ...novo, item: e.target.value })} />
          <input placeholder="Lote" value={novo.lote} onChange={e => setNovo({ ...novo, lote: e.target.value })} style={{ width: 90 }} />
          <input type="date" value={novo.validade} onChange={e => setNovo({ ...novo, validade: e.target.value })} />
          <input type="number" placeholder="Qtd" value={novo.quantidade || ''} onChange={e => setNovo({ ...novo, quantidade: +e.target.value })} style={{ width: 70 }} />
          <input type="number" placeholder="Mín." value={novo.minimo || ''} onChange={e => setNovo({ ...novo, minimo: +e.target.value })} style={{ width: 70 }} />
          <button className="p" onClick={adicionar}>Adicionar</button>
        </div>
        {erro && <p className="erro">{erro}</p>}
      </div>
      <table>
        <thead><tr><th>Viatura</th><th>Item</th><th>Lote</th><th>Validade</th><th>Situação</th><th>Qtd / mín.</th><th>Movimentar</th></tr></thead>
        <tbody>{lista.map(i => (
          <tr key={i.id}>
            <td>{pref(i.viatura_id)}</td><td>{i.item}</td><td>{i.lote ?? '—'}</td><td>{fmtData(i.validade)}</td><td><TagPrazo dias={diasAte(i.validade)} /></td>
            <td>{i.quantidade < i.minimo ? <Tag cor="al">{i.quantidade} / {i.minimo}</Tag> : `${i.quantidade} / ${i.minimo}`}</td>
            <td><button className="p s" onClick={() => mover(i, 'entrada')}>+1</button> <button className="p s g" onClick={() => mover(i, 'saida')}>−1</button>{' '}
              <select value="" onChange={e => e.target.value && mover(i, 'transferencia', +e.target.value)}><option value="">Transferir 1 para…</option>{vs.filter(v => v.id !== i.viatura_id).map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select></td>
          </tr>))}</tbody>
      </table>
      {!lista.length && <p className="nota">Nenhum item cadastrado.</p>}
    </>
  )
}
