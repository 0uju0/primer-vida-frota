import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'

type Perfil = { id: string; nome: string; perfil: 'gestor' | 'motorista' }
const Ctx = createContext<{ sessao: Session | null; perfil: Perfil | null; carregando: boolean }>({ sessao: null, perfil: null, carregando: true })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null)
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [carregando, setCarregando] = useState(true)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSessao(data.session); if (!data.session) setCarregando(false) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!sessao) { setPerfil(null); return }
    supabase.from('perfis').select('id,nome,perfil').eq('id', sessao.user.id).single()
      .then(({ data }) => { setPerfil(data as Perfil | null); setCarregando(false) })
  }, [sessao])
  return <Ctx.Provider value={{ sessao, perfil, carregando }}>{children}</Ctx.Provider>
}
export const useAuth = () => useContext(Ctx)
