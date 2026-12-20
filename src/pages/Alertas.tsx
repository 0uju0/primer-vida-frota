import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Alerta } from '../lib/tipos'
import { Tag } from '../components/Tag'
import { agrupar } from '../lib/alertas'

export default function Alertas() {
  const [al, setAl] = useState<Alerta[]>([]), [dest, setDest] = useState<{ id: number; email: string; ativo: boolean }[]>([]), [email, setEmail] = useState(''), [msg, setMsg] = useState('')
  const carregar = () => { supabase.from('v_alertas').select('*').order('nivel', { ascending: false }).then(r => setAl(r.data ?? [])); supabase.from('alerta_destinatarios').select('*').order('email').then(r => setDest(r.data ?? [])) }
  useEffect(() => { carregar() }, [])
  async function testar() {
    setMsg('Enviando…')
    const { data, error } = await supabase.functions.invoke('alertas-email', { body: { teste: true } })
    setMsg(error ? 'Falhou: ' + error.message : `E-mail enviado para ${data?.enviados ?? 0} destinatário(s).`)
  }
  const g = agrupar(al), crit = al.filter(x => x.nivel === 3).length
  const sec = (n: number, nome: string, aberto: boolean) => {
    const l = g.filter(x => x.nivel === n)
    return l.length ? <details className="grp" open={aberto}><summary><Tag cor={n === 3 ? 'al' : n === 2 ? 'wn' : 'ok'}>{nome}</Tag> <b>{l.length}</b></summary>
      <ul className="alr">{l.map((a, i) => <li key={i} className={'g' + a.nivel}>{a.prefixo}: {a.texto}</li>)}</ul></details> : null
  }
  return (
    <>
      <div className="box"><b>{al.length ? 'O que precisa de atenção' : 'Nenhum alerta'}</b>
        {sec(3, 'Crítico', true)}{sec(2, 'Importante', crit === 0)}{sec(1, 'Atenção', false)}
        {!al.length && <p className="nota">Documentos, validades, revisões e checklists estão em dia.</p>}</div>
      <details className="box mailbox"><summary><b>E-mail automático aos gestores</b><span className="nota">Toda manhã às 7h e quando surge um alerta crítico</span></summary>
        <div className="row"><input type="email" placeholder="email@empresa.com.br" value={email} onChange={e => setEmail(e.target.value)} />
          <button className="p" onClick={async () => { if (email) { await supabase.from('alerta_destinatarios').insert({ email }); setEmail(''); carregar() } }}>Adicionar</button></div>
        <ul>{dest.map(d => <li key={d.id}>{d.email} <button className="p s g" onClick={async () => { await supabase.from('alerta_destinatarios').delete().eq('id', d.id); carregar() }}>remover</button></li>)}</ul>
        {!dest.length && <p className="nota">Ninguém cadastrado ainda. Adicione pelo menos um e-mail para receber os avisos.</p>}
        <button className="p" onClick={testar}>Enviar e-mail agora</button>{msg && <p>{msg}</p>}</details>
    </>)
}
