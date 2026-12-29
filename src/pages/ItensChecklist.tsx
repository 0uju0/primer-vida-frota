import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Tag } from '../components/Tag'

type Item = { id: number; tipo: 'basica' | 'uti'; descricao: string; ordem: number; ativo: boolean; essencial: boolean; grupo: 'Veículo' | 'Materiais' }

// Gestor edita os itens que o motorista confere em cada tipo de viatura.
// Item "essencial" que faltar no checklist gera alerta crítico com e-mail imediato.
export default function ItensChecklist() {
  const [itens, setItens] = useState<Item[]>([]), [tipo, setTipo] = useState<'basica' | 'uti'>('basica'), [novo, setNovo] = useState(''), [essencial, setEssencial] = useState(false), [msg, setMsg] = useState(''), [grupo, setGrupo] = useState<Item['grupo']>('Materiais')
  const carregar = () => supabase.from('checklist_modelo_itens').select('*').order('ordem').then(r => setItens(r.data ?? []))
  useEffect(() => { carregar() }, [])
  const doTipo = itens.filter(i => i.tipo === tipo)
  async function mudar(id: number, campos: Partial<Item>) {
    const { error } = await supabase.from('checklist_modelo_itens').update(campos).eq('id', id)
    setMsg(error ? 'Erro: ' + error.message : ''); carregar()
  }
  async function adicionar() {
    if (!novo.trim()) return setMsg('Escreva o item.')
    const ordem = Math.max(0, ...doTipo.map(i => i.ordem)) + 1
    const { error } = await supabase.from('checklist_modelo_itens').insert({ tipo, descricao: novo.trim(), ordem, essencial, grupo })
    setMsg(error ? 'Erro: ' + error.message : 'Item adicionado.'); if (!error) { setNovo(''); setEssencial(false); carregar() }
  }
  async function mover(i: Item, d: -1 | 1) {
    const lista = doTipo.filter(x => x.ativo === i.ativo), pos = lista.findIndex(x => x.id === i.id), outro = lista[pos + d]
    if (!outro) return
    await supabase.from('checklist_modelo_itens').update({ ordem: outro.ordem }).eq('id', i.id)
    await supabase.from('checklist_modelo_itens').update({ ordem: i.ordem === outro.ordem ? i.ordem + d : i.ordem }).eq('id', outro.id)
    carregar()
  }
  return (
    <>
      <div className="box"><b>Itens do checklist</b>
        <div className="row">
          <button className={'p s' + (tipo === 'basica' ? '' : ' g')} onClick={() => setTipo('basica')}>Básica</button>
          <button className={'p s' + (tipo === 'uti' ? '' : ' g')} onClick={() => setTipo('uti')}>UTI</button>
        </div>
        <table><tbody>{doTipo.map(i => (
          <tr key={i.id} style={{ opacity: i.ativo ? 1 : .5 }}>
            <td>{i.descricao} <Tag cor="bx">{i.grupo}</Tag> {i.essencial && <Tag cor="al">essencial</Tag>} {!i.ativo && <Tag cor="wn">desativado</Tag>}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              <button className="p s g" onClick={() => mover(i, -1)} aria-label="subir">↑</button>
              <button className="p s g" onClick={() => mover(i, 1)} aria-label="descer">↓</button>
              <button className="p s g" onClick={() => mudar(i.id, { essencial: !i.essencial })}>{i.essencial ? 'tirar essencial' : 'marcar essencial'}</button>
              <button className="p s g" onClick={() => mudar(i.id, { ativo: !i.ativo })}>{i.ativo ? 'desativar' : 'reativar'}</button>
            </td></tr>))}</tbody></table>
        <div className="row">
          <input placeholder="Novo item, ex.: Aspirador de secreção" value={novo} onChange={e => setNovo(e.target.value)} />
          <select aria-label="Grupo" value={grupo} onChange={e => setGrupo(e.target.value as Item['grupo'])}><option>Veículo</option><option>Materiais</option></select>
          <label><input type="checkbox" checked={essencial} onChange={e => setEssencial(e.target.checked)} /> essencial</label>
          <button className="p" onClick={adicionar}>Adicionar</button>
        </div>
        {msg && <p>{msg}</p>}
        <p className="nota">Itens desativados somem do checklist, mas o histórico antigo continua guardado. Se um item essencial faltar na conferência, os gestores recebem um e-mail em até 10 minutos.</p>
      </div>
    </>)
}
