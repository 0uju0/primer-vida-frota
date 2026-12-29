import { useState } from 'react'
import { supabase } from '../lib/supabase'
import Entrada from '../components/Entrada'

/** Abre o link de acesso. O código só é usado no clique: a prévia do WhatsApp abre o endereço e gastaria o link. */
export default function Entrar({ tipo, codigo, aoEntrar }: { tipo: 'invite' | 'recovery'; codigo: string; aoEntrar: () => void }) {
  const [msg, setMsg] = useState(''), [indo, setIndo] = useState(false)
  async function entrar() {
    setIndo(true)
    const { error } = await supabase.auth.verifyOtp({ token_hash: codigo, type: tipo })
    setIndo(false)
    if (error) return setMsg('Este link já foi usado ou venceu. Peça um novo ao gestor.')
    aoEntrar()
  }
  return <Entrada><div className="box login"><h2>Seu acesso está pronto</h2><p>Na próxima tela você cria a sua senha.</p>{msg && <p className="erro" role="alert">{msg}</p>}
    <button className="p largo" disabled={indo} onClick={entrar}>Criar minha senha</button></div></Entrada>
}
