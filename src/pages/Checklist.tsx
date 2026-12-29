import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { salvarOuEnfileirar, pendentes } from '../lib/fila'
import { enviarFoto, useMeuTurno } from '../lib/dados'

type Viatura = { id: number; prefixo: string; tipo: 'basica' | 'uti'; km_atual: number }
type Item = { descricao: string; tipo: string; grupo: 'Veículo' | 'Materiais' }
const GRUPOS = ['Veículo', 'Materiais'] as const

export default function Checklist() {
  const [viaturas, setViaturas] = useState<Viatura[]>([])
  const [modelos, setModelos] = useState<Item[]>([])
  const [vid, setVid] = useState<number>()
  const [turno, setTurno] = useState<'dia' | 'noite'>('dia')
  const [km, setKm] = useState<number | ''>('')
  const [obs, setObs] = useState('')
  const [falta, setFalta] = useState<Record<string, boolean>>({})
  const [msg, setMsg] = useState('')
  const [fotos, setFotos] = useState<Record<string, File>>({})

  useEffect(() => {
    supabase.from('viaturas').select('id,prefixo,tipo,km_atual').eq('status', 'operando').order('prefixo')
      .then(({ data }) => { setViaturas(data ?? []) })
    supabase.from('checklist_modelo_itens').select('descricao,tipo,grupo').eq('ativo', true).order('ordem')
      .then(({ data }) => setModelos(data ?? []))
  }, [])

  const { turno: meuTurno } = useMeuTurno()
  useEffect(() => { if (meuTurno) setVid(atual => atual ?? meuTurno.viatura_id) }, [meuTurno])

  const v = viaturas.find(x => x.id === vid)
  const doTipo = modelos.filter(m => m.tipo === v?.tipo), itens = doTipo.map(m => m.descricao)

  async function enviar() {
    if (!v) return setMsg('Escolha a viatura.')
    const r = await salvarOuEnfileirar({
      viatura_id: v.id, turno, km: km === '' ? null : km, observacoes: obs, feito_em: new Date().toISOString(),
      respostas: await Promise.all(itens.map(async i => ({ item: i, ok: !falta[i], foto_path: fotos[i] && navigator.onLine ? await enviarFoto(fotos[i]) : null }))),
    })
    setMsg(r === 'enviado' ? 'Checklist enviado.' : `Sem internet: checklist guardado no aparelho (${pendentes()} na fila).`)
    setFalta({}); setObs(''); setFotos({})
  }

  return (
    <div className="box">
      <h2>Conferência da viatura</h2>
      <div className="row">
        <select aria-label="Viatura" value={vid ?? 0} onChange={e => setVid(+e.target.value || undefined)}><option value={0}>Viatura…</option>{viaturas.map(x => <option key={x.id} value={x.id}>{x.prefixo}</option>)}</select>
        <select value={turno} onChange={e => setTurno(e.target.value as 'dia' | 'noite')}><option value="dia">Dia</option><option value="noite">Noite</option></select>
        <input type="number" placeholder={`Km (último: ${v?.km_atual ?? '-'})`} value={km} onChange={e => setKm(e.target.value ? +e.target.value : '')} />
      </div>
      {GRUPOS.map(g => doTipo.some(m => m.grupo === g) && <section key={g}><h3>{g}</h3>{doTipo.filter(m => m.grupo === g).map(({ descricao: i }) => (
        <label key={i} className="item"><input type="checkbox" checked={!falta[i]} onChange={e => setFalta({ ...falta, [i]: !e.target.checked })} /> {i}
          <input type="file" accept="image/*" capture="environment" style={{ marginLeft: 'auto', maxWidth: 190 }} onChange={e => { const f = e.target.files?.[0]; if (f) setFotos({ ...fotos, [i]: f }) }} /></label>
      ))}</section>)}
      <textarea placeholder="Observações" value={obs} onChange={e => setObs(e.target.value)} />
      <p className="nota">Desmarque o que estiver faltando ou com problema. Depois de enviado, o checklist não pode ser alterado. Sem internet, o checklist é guardado sem as fotos.</p>
      <button className="p" onClick={enviar}>Enviar checklist</button>
      {msg && <p>{msg}</p>}
    </div>
  )
}
