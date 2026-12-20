import { useState } from 'react'
import { supabase } from '../lib/supabase'
import Entrada from '../components/Entrada'

export default function Login() {
  const [email, setEmail] = useState(''), [senha, setSenha] = useState(''), [erro, setErro] = useState(''), [aviso, setAviso] = useState('')
  async function entrar(e: React.FormEvent) {
    e.preventDefault(); setErro('')
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) setErro(error.message.includes('Invalid login') ? 'E-mail ou senha inválidos.' : 'Não foi possível entrar: ' + error.message)
  }
  return (
    <Entrada><form className="box login" onSubmit={entrar}>
      <h2>Entrar</h2>
      <p className="nota">Use o e-mail e a senha que você recebeu do gestor.</p>
      <input type="email" placeholder="E-mail" value={email} onChange={e => setEmail(e.target.value)} required />
      <input type="password" placeholder="Senha" value={senha} onChange={e => setSenha(e.target.value)} required />
      {erro && <p className="erro">{erro}</p>}
      <button className="p">Entrar</button>
      <a href="#" onClick={async e => { e.preventDefault(); if (!email) return setErro('Digite seu e-mail acima primeiro.'); await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin }); setErro(''); setAviso('Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha.') }}>Esqueci minha senha</a>
      {aviso && <p className="nota">{aviso}</p>}
    </form></Entrada>
  )
}
