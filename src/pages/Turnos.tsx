import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useViaturas } from '../lib/dados'
import type { Turno } from '../lib/tipos'
import { fmtNum } from '../lib/util'
import { Tag } from '../components/Tag'

const HORAS_LONGO = 24
export default function Turnos() {
  const { pref } = useViaturas()
  const [ts, setTs] = useState<Turno[]>([]), [msg, setMsg] = useState('')
  const carregar = () => supabase.from('turnos').select('*, perfis(nome)').order('inicio', { ascending: false }).limit(200).then(r => { setTs((r.data as Turno[]) ?? []); if (r.error) setMsg(r.error.message) })
  useEffect(() => { carregar() }, [])
  async function encerrar(t: Turno) {
    const { error } = await supabase.from('turnos').update({ fim: new Date().toISOString() }).eq('id', t.id)
    setMsg(error?.message ?? 'Turno encerrado sem km final.'); carregar()
  }
  const hora = (d: string) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  const abertos = ts.filter(t => !t.fim), fechados = ts.filter(t => t.fim)
  const horas = (t: Turno) => (Date.now() - new Date(t.inicio).getTime()) / 3600000
  return (
    <>
      {msg && <p role="status">{msg}</p>}
      <div className="box"><b>{abertos.length ? 'Em turno agora' : 'Ninguém em turno agora'}</b>
        {abertos.length ? <table><thead><tr><th>Motorista</th><th>Viatura</th><th>Desde</th><th>Km inicial</th><th></th></tr></thead><tbody>{abertos.map(t =>
          <tr key={t.id}><td>{t.perfis?.nome}</td><td>{pref(t.viatura_id)}</td><td>{hora(t.inicio)} {horas(t) > HORAS_LONGO && <Tag cor="wn">mais de {HORAS_LONGO} h</Tag>}</td><td>{fmtNum(t.km_inicial)}</td>
            <td><button className="p s g" onClick={() => encerrar(t)}>Encerrar turno esquecido</button></td></tr>)}</tbody></table>
          : <p className="nota">O motorista inicia o turno pelo celular, em "Meu turno".</p>}</div>
      {fechados.length > 0 && <table><thead><tr><th>Motorista</th><th>Viatura</th><th>Início</th><th>Fim</th><th>Km rodados</th></tr></thead><tbody>{fechados.map(t =>
        <tr key={t.id}><td>{t.perfis?.nome}</td><td>{pref(t.viatura_id)}</td><td>{hora(t.inicio)}</td><td>{hora(t.fim!)}</td><td>{t.km_final == null ? 'não informado' : fmtNum(t.km_final - t.km_inicial)}</td></tr>)}</tbody></table>}
    </>)
}
