import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [email, setEmail] = useState(''), [senha, setSenha] = useState(''), [erro, setErro] = useState('')
  async function entrar(e: React.FormEvent) {
    e.preventDefault(); setErro('')
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) setErro(error.message.includes('Invalid login') ? 'E-mail ou senha inválidos.' : 'Não foi possível entrar: ' + error.message)
  }
  return (
    <form className="box login" onSubmit={entrar}>
      <h2>Entrar</h2>
      <input type="email" placeholder="E-mail" value={email} onChange={e => setEmail(e.target.value)} required />
      <input type="password" placeholder="Senha" value={senha} onChange={e => setSenha(e.target.value)} required />
      {erro && <p className="erro">{erro}</p>}
      <button className="p">Entrar</button>
    </form>
  )
}
