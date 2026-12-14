import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useViaturas } from '../lib/dados'
import { Tag } from '../components/Tag'
import Foto from '../components/Foto'

type Linha = { id: string; viatura_id: number; turno: string; km: number | null; observacoes: string | null; feito_em: string; perfis: { nome: string } | null; checklist_respostas: { item: string; ok: boolean; foto_path: string | null }[] }

export default function Historico({ gestor = false }: { gestor?: boolean }) {
  const { vs, pref } = useViaturas()
  const [linhas, setLinhas] = useState<Linha[]>([]), [fv, setFv] = useState(0)
  useEffect(() => {
    let q = supabase.from('checklists').select('id,viatura_id,turno,km,observacoes,feito_em,perfis(nome),checklist_respostas(item,ok,foto_path)').order('feito_em', { ascending: false }).limit(200)
    if (fv) q = q.eq('viatura_id', fv)
    q.then(r => setLinhas((r.data as unknown as Linha[]) ?? []))
  }, [fv])
  return (
    <div className="box"><h2>{gestor ? 'Histórico de checklists' : 'Meus checklists'}</h2>
      {gestor && <div className="row">Viatura: <select value={fv} onChange={e => setFv(+e.target.value)}><option value={0}>Todas</option>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select></div>}
      {linhas.length ? <table><thead><tr><th>Data</th><th>Viatura</th>{gestor && <th>Motorista</th>}<th>Turno</th><th>Km</th><th>Itens faltando</th><th>Obs.</th><th>Fotos</th></tr></thead>
        <tbody>{linhas.map(l => { const f = l.checklist_respostas.filter(r => !r.ok).map(r => r.item); return (
          <tr key={l.id}><td>{new Date(l.feito_em).toLocaleString('pt-BR')}</td><td>{pref(l.viatura_id)}</td>{gestor && <td>{l.perfis?.nome}</td>}<td>{l.turno}</td><td>{l.km ?? ''}</td>
            <td>{f.length ? <Tag cor="al">{f.join(', ')}</Tag> : <Tag cor="ok">Completo</Tag>}</td><td>{l.observacoes}</td>
            <td>{l.checklist_respostas.filter(r => r.foto_path).map(r => <Foto key={r.foto_path} caminho={r.foto_path} />)}</td></tr>) })}</tbody></table>
        : <p className="nota">Nenhum checklist encontrado.</p>}
    </div>)
}
