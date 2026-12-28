import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { enviarFoto, useMeuTurno, useViaturas } from '../lib/dados'

export default function Avaria() {
  const { vs } = useViaturas(true)
  const [vid, setVid] = useState(0), [desc, setDesc] = useState(''), [grave, setGrave] = useState(false), [foto, setFoto] = useState<File | null>(null), [msg, setMsg] = useState('')
  const { turno } = useMeuTurno()
  useEffect(() => { if (turno) setVid(v => v || turno.viatura_id) }, [turno])
  async function enviar() {
    if (!vid || !desc) return setMsg('Escolha a viatura e descreva a avaria.')
    if (!navigator.onLine) return setMsg('Sem internet. Tente de novo quando a conexão voltar.')
    const foto_path = foto ? await enviarFoto(foto) : null
    if (foto && !foto_path) return setMsg('A foto não foi enviada. Tente de novo ou envie sem foto.')
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase.from('avarias').insert({ viatura_id: vid, descricao: desc, impede_uso: grave, foto_path, motorista_id: u.user?.id })
    setMsg(error ? 'Erro: ' + error.message : 'Avaria enviada ao gestor.' + (grave ? ' A viatura saiu de operação.' : ''))
    if (!error) { setDesc(''); setGrave(false); setFoto(null) }
  }
  return (
    <div className="box"><h2>Registrar avaria</h2>
      <div className="row"><select value={vid} onChange={e => setVid(+e.target.value)}><option value={0}>Viatura…</option>{vs.map(v => <option key={v.id} value={v.id}>{v.prefixo}</option>)}</select></div>
      <textarea placeholder="O que aconteceu?" value={desc} onChange={e => setDesc(e.target.value)} />
      <div className="row"><input type="file" accept="image/*" capture="environment" onChange={e => setFoto(e.target.files?.[0] ?? null)} />
        <label><input type="checkbox" checked={grave} onChange={e => setGrave(e.target.checked)} /> impede o uso da viatura</label></div>
      <button className="p" onClick={enviar}>Enviar ao gestor</button>{msg && <p>{msg}</p>}
    </div>)
}
