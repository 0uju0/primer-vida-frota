import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { OCORRENCIAS } from '../lib/tipos'
import { enviarFoto, useMeuTurno, useViaturas } from '../lib/dados'

export default function Avaria() {
  const { vs } = useViaturas(true)
  const [vid, setVid] = useState(0), [desc, setDesc] = useState(''), [grave, setGrave] = useState(false), [foto, setFoto] = useState<File | null>(null), [msg, setMsg] = useState(''), [tipo, setTipo] = useState('avaria'), [local, setLocal] = useState(''), [paciente, setPaciente] = useState(false)
  const { turno } = useMeuTurno()
  useEffect(() => { if (turno) setVid(v => v || turno.viatura_id) }, [turno])
  async function enviar() {
    if (!vid || !desc) return setMsg('Escolha a viatura e descreva o que aconteceu.')
    if (!navigator.onLine) return setMsg('Sem internet. Tente de novo quando a conexão voltar.')
    const foto_path = foto ? await enviarFoto(foto) : null
    if (foto && !foto_path) return setMsg('A foto não foi enviada. Tente de novo ou envie sem foto.')
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase.from('avarias').insert({ viatura_id: vid, descricao: desc, impede_uso: grave, tipo, local: local || null, paciente_a_bordo: tipo !== 'avaria' && paciente, foto_path, motorista_id: u.user?.id })
    setMsg(error ? 'Erro: ' + error.message : 'Ocorrência enviada ao gestor.' + (grave ? ' A viatura saiu de operação.' : ''))
    if (!error) { setDesc(''); setLocal(''); setPaciente(false); setGrave(false); setFoto(null) }
  }
  return (
    <div className="box estreita">
      <label className="campo">O que foi<select value={tipo} onChange={e => { setTipo(e.target.value); if (e.target.value !== 'avaria') setGrave(true) }}>{Object.entries(OCORRENCIAS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
      {tipo !== 'avaria' && <p className="erro">Primeiro cuide da segurança e avise a central. Registre aqui depois.</p>}
      <label className="campo">Viatura<select value={vid} onChange={e => setVid(+e.target.value)}><option value={0}>Escolha…</option>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select></label>
      <label className="campo">O que aconteceu<textarea rows={3} value={desc} onChange={e => setDesc(e.target.value)} /><small>Não escreva nome nem dados de paciente.</small></label>
      {tipo !== 'avaria' && <><label className="campo">Local<input value={local} onChange={e => setLocal(e.target.value)} /></label>
        <label className="marcar"><input type="checkbox" checked={paciente} onChange={e => setPaciente(e.target.checked)} /> Havia paciente a bordo</label></>}
      <label className="campo">Foto (opcional)<input key={foto ? 'com' : 'sem'} type="file" accept="image/*" capture="environment" onChange={e => setFoto(e.target.files?.[0] ?? null)} />{foto && <small>{foto.name}</small>}</label>
      <label className="marcar"><input type="checkbox" checked={grave} onChange={e => setGrave(e.target.checked)} /> A viatura não pode rodar</label>
      {msg && <p role="status">{msg}</p>}
      <button className="p largo" onClick={enviar}>Enviar ao gestor</button>
    </div>)
}
