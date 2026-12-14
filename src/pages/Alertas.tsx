import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Alerta } from '../lib/tipos'
import { Tag } from '../components/Tag'

export default function Alertas() {
  const [al, setAl] = useState<Alerta[]>([]), [dest, setDest] = useState<{ id: number; email: string; ativo: boolean }[]>([]), [email, setEmail] = useState(''), [msg, setMsg] = useState('')
  const carregar = () => { supabase.from('v_alertas').select('*').order('nivel', { ascending: false }).then(r => setAl(r.data ?? [])); supabase.from('alerta_destinatarios').select('*').order('email').then(r => setDest(r.data ?? [])) }
  useEffect(() => { carregar() }, [])
  async function testar() {
    setMsg('Enviando…')
    const { data, error } = await supabase.functions.invoke('alertas-email', { body: { teste: true } })
    setMsg(error ? 'Falhou: ' + error.message : `E-mail enviado para ${data?.enviados ?? 0} destinatário(s).`)
  }
  return (
    <>
      <div className="box"><b>Alertas ativos ({al.length})</b>
        <table><tbody>{al.map((a, i) => <tr key={i}><td><Tag cor={a.nivel === 3 ? 'al' : a.nivel === 2 ? 'wn' : 'ok'}>{['', 'Atenção', 'Importante', 'Crítico'][a.nivel]}</Tag></td><td>{a.prefixo}: {a.texto}</td></tr>)}</tbody></table>
        {!al.length && <p className="nota">Nenhum alerta.</p>}</div>
      <div className="box"><b>Quem recebe os e-mails de alerta</b>
        <div className="row"><input type="email" placeholder="email@empresa.com.br" value={email} onChange={e => setEmail(e.target.value)} />
          <button className="p" onClick={async () => { if (email) { await supabase.from('alerta_destinatarios').insert({ email }); setEmail(''); carregar() } }}>Adicionar</button></div>
        <ul>{dest.map(d => <li key={d.id}>{d.email} <button className="p s g" onClick={async () => { await supabase.from('alerta_destinatarios').delete().eq('id', d.id); carregar() }}>remover</button></li>)}</ul>
        <button className="p" onClick={testar}>Enviar e-mail agora</button>{msg && <p>{msg}</p>}
        <p className="nota">O resumo é enviado toda manhã, às 7h. Alertas críticos novos (documento vencido, item essencial faltando, avaria que impede uso, revisão atrasada) saem na hora, em até 10 minutos.</p></div>
    </>)
}
