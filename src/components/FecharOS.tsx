import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { enviarFoto } from '../lib/dados'
import type { OS, Viatura } from '../lib/tipos'
import { fmtReais, hoje, iso } from '../lib/util'

type Props = { os: OS; viatura?: Viatura; parceiros: { id: number; nome: string }[]; outraAberta: boolean; aoTerminar: () => void; aoCancelar: () => void }
const KM_SUGERIDO = 10000, MESES_SUGERIDOS = 6

export default function FecharOS({ os, viatura, parceiros, outraAberta, aoTerminar, aoCancelar }: Props) {
  const preventiva = os.tipo === 'preventiva', emOficina = viatura?.status === 'oficina', h = hoje()
  const [f, setF] = useState({ pecas: os.custo_pecas ? String(os.custo_pecas) : '', mao: os.custo_mao_obra ? String(os.custo_mao_obra) : '', parceiro_id: os.parceiro_id ?? 0, liberar: emOficina && !outraAberta,
    revisao_km: preventiva && viatura ? String(viatura.km_atual + KM_SUGERIDO) : '', revisao_data: preventiva ? iso(new Date(h.getFullYear(), h.getMonth() + MESES_SUGERIDOS, h.getDate())) : '' })
  const [nota, setNota] = useState<File | null>(null), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false)
  async function concluir() {
    setSalvando(true); setErro('')
    const falha = (m: string) => { setErro(m); setSalvando(false) }
    const anexo = nota ? await enviarFoto(nota) : os.anexo_path
    if (nota && !anexo) return falha('A nota não foi enviada. Tente de novo ou conclua sem ela.')
    const { error } = await supabase.from('ordens_servico').update({ status: 'concluida', concluida_em: new Date().toISOString(), custo_pecas: +f.pecas || 0, custo_mao_obra: +f.mao || 0, parceiro_id: f.parceiro_id || null, anexo_path: anexo }).eq('id', os.id)
    if (error) return falha('Não foi concluída: ' + error.message)
    const campos: Partial<Viatura> = {}
    if (f.liberar) campos.status = 'operando'
    if (preventiva) { if (f.revisao_km) campos.revisao_km = +f.revisao_km; if (f.revisao_data) campos.revisao_data = f.revisao_data }
    if (Object.keys(campos).length) { const r = await supabase.from('viaturas').update(campos).eq('id', os.viatura_id); if (r.error) return falha('A OS foi concluída, mas a viatura não foi atualizada: ' + r.error.message) }
    aoTerminar()
  }
  return (
    <div className="box"><b>Concluir OS {os.id} da {viatura?.prefixo}</b><p>{os.descricao}</p>
      <div className="campos">
        <label className="campo">Peças (R$)<input type="number" inputMode="decimal" min={0} step="0.01" value={f.pecas} onChange={e => setF({ ...f, pecas: e.target.value })} /></label>
        <label className="campo">Mão de obra (R$)<input type="number" inputMode="decimal" min={0} step="0.01" value={f.mao} onChange={e => setF({ ...f, mao: e.target.value })} /></label>
        <label className="campo">Quem fez<select value={f.parceiro_id} onChange={e => setF({ ...f, parceiro_id: +e.target.value })}><option value={0}>Não informado</option>{parceiros.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
        <label className="campo">Nota ou orçamento (foto ou PDF)<input type="file" accept="image/*,application/pdf" onChange={e => setNota(e.target.files?.[0] ?? null)} /></label>
        {preventiva && <><label className="campo">Próxima revisão (km)<input type="number" value={f.revisao_km} onChange={e => setF({ ...f, revisao_km: e.target.value })} /></label>
          <label className="campo">Próxima revisão (data)<input type="date" value={f.revisao_data} onChange={e => setF({ ...f, revisao_data: e.target.value })} /><small>Sugestão do sistema. Use o intervalo do manual do veículo.</small></label></>}
      </div>
      {emOficina && <label className="marcar"><input type="checkbox" checked={f.liberar} onChange={e => setF({ ...f, liberar: e.target.checked })} /> Liberar a viatura para operar</label>}
      {outraAberta && <p className="nota">Esta viatura tem outra OS aberta.</p>}
      <p>Total: <b>{fmtReais((+f.pecas || 0) + (+f.mao || 0))}</b></p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="row"><button className="p" disabled={salvando} onClick={concluir}>{salvando ? 'Concluindo…' : 'Concluir OS'}</button><button className="p g" onClick={aoCancelar}>Voltar</button></div></div>)
}
