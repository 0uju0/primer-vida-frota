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
  const [resp, setResp] = useState<Record<string, boolean>>({}) // sem resposta até o motorista tocar em Certo ou Problema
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
  const doTipo = modelos.filter(m => m.tipo === v?.tipo), itens = doTipo.map(m => m.descricao), faltam = itens.filter(i => resp[i] === undefined).length
  useEffect(() => { setResp({}); setFotos({}) }, [vid])

  async function enviar() {
    if (!v) return setMsg('Escolha a viatura.')
    if (!itens.length) return setMsg('Os itens do checklist não foram carregados. Abra a tela com internet ou use a ficha de papel.')
    if (faltam) return setMsg(faltam === 1 ? 'Falta responder 1 item.' : `Faltam responder ${faltam} itens.`)
    const r = await salvarOuEnfileirar({
      viatura_id: v.id, turno, km: km === '' ? null : km, observacoes: obs, feito_em: new Date().toISOString(),
      respostas: await Promise.all(itens.map(async i => ({ item: i, ok: resp[i], foto_path: fotos[i] && navigator.onLine ? await enviarFoto(fotos[i]) : null }))),
    })
    setMsg(r === 'enviado' ? 'Checklist enviado.' : `Sem internet: checklist guardado no aparelho (${pendentes()} na fila).`)
    setResp({}); setObs(''); setFotos({})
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
        <div key={i} className={'item' + (resp[i] === false ? ' ruim' : resp[i] ? ' bom' : '')} role="group" aria-label={i}><span className="nome">{i}</span>
          <span className="resp"><button type="button" aria-pressed={resp[i] === true} onClick={() => setResp({ ...resp, [i]: true })}>Certo</button><button type="button" aria-pressed={resp[i] === false} onClick={() => setResp({ ...resp, [i]: false })}>Problema</button></span>
          <input type="file" aria-label={`Foto de ${i}`} accept="image/*" capture="environment" onChange={e => { const f = e.target.files?.[0]; if (f) setFotos({ ...fotos, [i]: f }) }} /></div>
      ))}</section>)}
      <textarea placeholder="Observações" value={obs} onChange={e => setObs(e.target.value)} />
      <p className="nota">Olhe cada item e toque em Certo ou Problema. O que estiver faltando também é Problema. Depois de enviado, o checklist não pode ser alterado. Sem internet, o checklist é guardado sem as fotos.</p>
      {v && itens.length > 0 && <p><b>{itens.length - faltam} de {itens.length}</b> itens respondidos</p>}
      <button className="p" onClick={enviar}>Enviar checklist</button>
      {msg && <p role="status">{msg}</p>}
    </div>
  )
}
