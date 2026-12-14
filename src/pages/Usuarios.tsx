import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

type P = { id: string; nome: string; perfil: 'gestor' | 'motorista'; ativo: boolean }
export default function Usuarios() {
  const [ps, setPs] = useState<P[]>([]), [n, setN] = useState({ nome: '', email: '', perfil: 'motorista' }), [msg, setMsg] = useState('')
  const carregar = () => supabase.from('perfis').select('id,nome,perfil,ativo').order('nome').then(r => setPs(r.data ?? []))
  useEffect(() => { carregar() }, [])
  const mudar = async (id: string, c: Partial<P>) => { const { error } = await supabase.from('perfis').update(c).eq('id', id); setMsg(error?.message ?? ''); carregar() }
  async function convidar() {
    if (!n.nome || !n.email) return setMsg('Preencha nome e e-mail.')
    setMsg('Enviando convite…')
    const { data, error } = await supabase.functions.invoke('convidar-usuario', { body: { ...n, redirect: location.protocol.startsWith('http') ? location.origin : undefined } })
    setMsg(error ? 'Falhou: ' + error.message : data?.erro ? 'Falhou: ' + data.erro : `Convite enviado para ${n.email}. A pessoa recebe um e-mail para criar a senha.`)
    if (!error && !data?.erro) { setN({ nome: '', email: '', perfil: 'motorista' }); carregar() }
  }
  return (
    <>
      <div className="box"><b>Convidar pessoa</b>
        <div className="row"><input placeholder="Nome" value={n.nome} onChange={e => setN({ ...n, nome: e.target.value })} />
          <input type="email" placeholder="E-mail" value={n.email} onChange={e => setN({ ...n, email: e.target.value })} />
          <select value={n.perfil} onChange={e => setN({ ...n, perfil: e.target.value })}><option value="motorista">Motorista</option><option value="gestor">Gestor</option></select>
          <button className="p" onClick={convidar}>Convidar</button></div>{msg && <p>{msg}</p>}</div>
      <table><thead><tr><th>Nome</th><th>Perfil</th><th>Acesso</th></tr></thead>
        <tbody>{ps.map(p => <tr key={p.id}><td>{p.nome}</td>
          <td><select value={p.perfil} onChange={e => mudar(p.id, { perfil: e.target.value as P['perfil'] })}><option value="motorista">Motorista</option><option value="gestor">Gestor</option></select></td>
          <td><label><input type="checkbox" checked={p.ativo} onChange={e => mudar(p.id, { ativo: e.target.checked })} /> ativo</label></td></tr>)}</tbody></table>
      <p className="nota">Quem for desmarcado em "ativo" perde o acesso aos dados na hora.</p>
    </>)
}
