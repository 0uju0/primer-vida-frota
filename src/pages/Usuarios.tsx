import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { marca } from '../marca'

type P = { id: string; nome: string; perfil: 'gestor' | 'motorista'; ativo: boolean }
export default function Usuarios() {
  const [ps, setPs] = useState<P[]>([]), [n, setN] = useState({ nome: '', email: '', perfil: 'motorista' }), [msg, setMsg] = useState(''), [link, setLink] = useState<{ nome: string; url: string } | null>(null)
  const carregar = () => supabase.from('perfis').select('id,nome,perfil,ativo').order('nome').then(r => setPs(r.data ?? []))
  useEffect(() => { carregar() }, [])
  const mudar = async (id: string, c: Partial<P>) => { const { error } = await supabase.from('perfis').update(c).eq('id', id); setMsg(error?.message ?? ''); carregar() }

  async function gerar(corpo: { id: string } | typeof n, nome: string) {
    setLink(null); setMsg('Gerando o link…')
    const { data, error } = await supabase.functions.invoke('convidar-usuario', { body: corpo })
    const motivo = data?.erro ?? (error && 'context' in error ? (await (error.context as Response).json().catch(() => null))?.erro : null) ?? error?.message
    if (motivo || !data?.codigo) { setMsg('Não foi possível: ' + (motivo ?? 'sem resposta do servidor')); return false }
    setMsg(''); setLink({ nome, url: `${location.origin}/#/entrar/${data.tipo}/${data.codigo}` }); carregar(); return true
  }
  async function cadastrar() {
    if (!n.nome.trim() || !n.email.trim()) return setMsg('Preencha nome e e-mail.')
    if (await gerar({ ...n, nome: n.nome.trim(), email: n.email.trim() }, n.nome.trim())) setN({ nome: '', email: '', perfil: 'motorista' })
  }
  const texto = link ? `Olá, ${link.nome}! Este é o seu acesso ao sistema da ${marca.nome}. Abra e crie a sua senha: ${link.url}` : ''
  return (
    <>
      <div className="box"><b>Cadastrar pessoa</b>
        <div className="campos">
          <label className="campo">Nome<input value={n.nome} onChange={e => setN({ ...n, nome: e.target.value })} /></label>
          <label className="campo">E-mail<input type="email" value={n.email} onChange={e => setN({ ...n, email: e.target.value })} /></label>
          <label className="campo">Perfil<select value={n.perfil} onChange={e => setN({ ...n, perfil: e.target.value })}><option value="motorista">Motorista</option><option value="gestor">Gestor</option></select></label></div>
        <button className="p" onClick={cadastrar}>Cadastrar e gerar link</button>{msg && <p role="status">{msg}</p>}</div>
      {link && <div className="box urg calmo" role="status"><b>Link de acesso de {link.nome}</b>
        <p>Mande só para {link.nome}: quem abrir o link entra nesta conta. Ele serve uma vez e vence em pouco tempo; se vencer, gere outro.</p>
        <input readOnly aria-label="Link de acesso" value={link.url} onFocus={e => e.target.select()} style={{ width: '100%' }} />
        <div className="row"><a className="p s g" target="_blank" rel="noreferrer" href={'https://wa.me/?text=' + encodeURIComponent(texto)}>Enviar pelo WhatsApp</a>
          <button className="p s g" onClick={() => navigator.clipboard.writeText(texto).then(() => setMsg('Link copiado.'), () => setMsg('Selecione o link e copie.'))}>Copiar</button></div></div>}
      <table><thead><tr><th>Nome</th><th>Perfil</th><th>Acesso</th><th></th></tr></thead>
        <tbody>{ps.map(p => <tr key={p.id}><td>{p.nome}</td>
          <td><select aria-label={`Perfil de ${p.nome}`} value={p.perfil} onChange={e => mudar(p.id, { perfil: e.target.value as P['perfil'] })}><option value="motorista">Motorista</option><option value="gestor">Gestor</option></select></td>
          <td><label><input type="checkbox" checked={p.ativo} onChange={e => mudar(p.id, { ativo: e.target.checked })} /> ativo</label></td>
          <td>{p.ativo && <button className="p s g" onClick={() => gerar({ id: p.id }, p.nome)}>Gerar link de acesso</button>}</td></tr>)}</tbody></table>
      <p className="nota">Quem for desmarcado em "ativo" perde o acesso aos dados na hora. O link também serve para quem esqueceu a senha.</p>
    </>)
}
