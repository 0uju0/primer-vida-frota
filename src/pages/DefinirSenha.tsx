import { useState } from 'react'
import { supabase } from '../lib/supabase'
import Entrada from '../components/Entrada'

export default function DefinirSenha({ aoConcluir }: { aoConcluir: () => void }) {
  const [s1, setS1] = useState(''), [s2, setS2] = useState(''), [msg, setMsg] = useState('')
  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (s1.length < 8) return setMsg('A senha precisa ter pelo menos 8 caracteres.')
    if (s1 !== s2) return setMsg('As senhas não conferem.')
    const { error } = await supabase.auth.updateUser({ password: s1 })
    if (error) return setMsg('Erro: ' + error.message)
    aoConcluir()
  }
  return (
    <Entrada><form className="box login" onSubmit={salvar}>
      <h2>Crie sua senha</h2>
      <input type="password" placeholder="Nova senha" value={s1} onChange={e => setS1(e.target.value)} />
      <input type="password" placeholder="Repita a senha" value={s2} onChange={e => setS2(e.target.value)} />
      {msg && <p className="erro">{msg}</p>}
      <button className="p">Salvar senha</button>
    </form></Entrada>
  )
}
