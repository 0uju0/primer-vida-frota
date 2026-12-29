import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { enviarFoto } from '../lib/dados'
import type { OS, Viatura } from '../lib/tipos'
import { fmtReais } from '../lib/util'

type Props = { os: OS; viatura?: Viatura; parceiros: { id: number; nome: string }[]; outraAberta: boolean; aoTerminar: () => void; aoCancelar: () => void }

export default function FecharOS({ os, viatura, parceiros, outraAberta, aoTerminar, aoCancelar }: Props) {
  const preventiva = os.tipo === 'preventiva', emOficina = viatura?.status === 'oficina', intervalo = viatura?.revisao_intervalo_km
  const [f, setF] = useState({ pecas: os.custo_pecas ? String(os.custo_pecas) : '', mao: os.custo_mao_obra ? String(os.custo_mao_obra) : '', parceiro_id: os.parceiro_id ?? 0, liberar: emOficina && !outraAberta,
    interno: os.interno, profissional: os.profissional ?? '', horas: '', economia: '', revisao_km: viatura && intervalo ? String(viatura.km_atual + intervalo) : '', revisao_data: '' })
  const [nota, setNota] = useState<File | null>(null), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false)
  async function concluir() {
    setSalvando(true); setErro('')
    const falha = (m: string) => { setErro(m); setSalvando(false) }
    const anexo = nota ? await enviarFoto(nota) : os.anexo_path
    if (nota && !anexo) return falha('A nota não foi enviada. Tente de novo ou conclua sem ela.')
    const { error } = await supabase.from('ordens_servico').update({ status: 'concluida', concluida_em: new Date().toISOString(), custo_pecas: +f.pecas || 0, custo_mao_obra: +f.mao || 0, interno: f.interno, profissional: f.interno ? f.profissional || null : null, horas: f.interno && f.horas ? +f.horas : null, valor_economizado: f.interno && f.economia ? +f.economia : null, parceiro_id: f.interno ? null : f.parceiro_id || null, anexo_path: anexo }).eq('id', os.id)
    if (error) return falha('Não foi concluída: ' + error.message)
    const campos: Partial<Viatura> = {}
    if (f.liberar) campos.status = 'operando'
    if (preventiva) { if (f.revisao_km) campos.revisao_km = +f.revisao_km; if (f.revisao_data) campos.revisao_data = f.revisao_data } // em branco mantém o aviso anterior
    if (Object.keys(campos).length) { const r = await supabase.from('viaturas').update(campos).eq('id', os.viatura_id); if (r.error) return falha('A OS foi concluída, mas a viatura não foi atualizada: ' + r.error.message) }
    aoTerminar()
  }
  return (
    <div className="box"><b>Concluir OS {os.id} da {viatura?.prefixo}</b><p>{os.descricao}</p>
      <label className="marcar"><input type="checkbox" checked={f.interno} onChange={e => setF({ ...f, interno: e.target.checked })} /> Feito pela própria equipe</label>
      <div className="campos">
        <label className="campo">Peças (R$)<input type="number" inputMode="decimal" min={0} step="0.01" value={f.pecas} onChange={e => setF({ ...f, pecas: e.target.value })} /></label>
        <label className="campo">Mão de obra (R$)<input type="number" inputMode="decimal" min={0} step="0.01" value={f.mao} onChange={e => setF({ ...f, mao: e.target.value })} /></label>
        {f.interno ? <><label className="campo">Profissional<input value={f.profissional} onChange={e => setF({ ...f, profissional: e.target.value })} /></label>
          <label className="campo">Horas<input type="number" inputMode="decimal" min={0} step="0.5" value={f.horas} onChange={e => setF({ ...f, horas: e.target.value })} /></label>
          <label className="campo">Valor economizado (R$)<input type="number" inputMode="decimal" min={0} step="0.01" value={f.economia} onChange={e => setF({ ...f, economia: e.target.value })} /></label></> : <label className="campo">Quem fez<select value={f.parceiro_id} onChange={e => setF({ ...f, parceiro_id: +e.target.value })}><option value={0}>Não informado</option>{parceiros.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>}
        <label className="campo">Nota ou orçamento (foto ou PDF)<input type="file" accept="image/*,application/pdf" onChange={e => setNota(e.target.files?.[0] ?? null)} /></label>
        {preventiva && <><label className="campo">Próxima revisão (km)<input type="number" value={f.revisao_km} onChange={e => setF({ ...f, revisao_km: e.target.value })} /></label>
          <label className="campo">Próxima revisão (data)<input type="date" value={f.revisao_data} onChange={e => setF({ ...f, revisao_data: e.target.value })} /><small>{intervalo ? 'O km segue o intervalo cadastrado na ficha da viatura.' : 'Use o manual do veículo. O intervalo em km pode ficar salvo na ficha da viatura.'}</small></label></>}
      </div>
      {emOficina && <label className="marcar"><input type="checkbox" checked={f.liberar} onChange={e => setF({ ...f, liberar: e.target.checked })} /> Liberar a viatura para operar</label>}
      {outraAberta && <p className="nota">Esta viatura tem outra OS aberta.</p>}
      <p>Total: <b>{fmtReais((+f.pecas || 0) + (+f.mao || 0))}</b></p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="row"><button className="p" disabled={salvando} onClick={concluir}>{salvando ? 'Concluindo…' : 'Concluir OS'}</button><button className="p g" onClick={aoCancelar}>Voltar</button></div></div>)
}
