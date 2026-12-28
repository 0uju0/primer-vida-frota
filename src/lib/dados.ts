import { useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'
import type { Turno, Viatura } from './tipos'

export function useViaturas(soOperando = false) {
  const [vs, setVs] = useState<Viatura[]>([])
  const carregar = useCallback(async () => {
    let q = supabase.from('viaturas').select('*').order('prefixo')
    if (soOperando) q = q.eq('status', 'operando')
    const { data } = await q; setVs(data ?? [])
  }, [soOperando])
  useEffect(() => { carregar() }, [carregar])
  return { vs, carregar, pref: (id: number) => vs.find(v => v.id === id)?.prefixo ?? '?' }
}

export async function enviarFoto(arquivo: File): Promise<string | null> {
  const { data: u } = await supabase.auth.getUser()
  if (!u.user) return null
  const caminho = `${u.user.id}/${Date.now()}-${arquivo.name.replace(/[^\w.]/g, '_')}`
  const { error } = await supabase.storage.from('fotos').upload(caminho, arquivo, { contentType: arquivo.type })
  return error ? null : caminho
}
export async function urlFoto(caminho: string) {
  const { data } = await supabase.storage.from('fotos').createSignedUrl(caminho, 3600)
  return data?.signedUrl ?? ''
}
// Turno aberto da pessoa logada: as telas do motorista já abrem com a viatura certa.
export function useMeuTurno() {
  const [turno, setTurno] = useState<Turno | null>(null), [lido, setLido] = useState(false)
  const recarregar = useCallback(async () => {
    const { data: u } = await supabase.auth.getSession()
    if (!u.session) return
    const { data } = await supabase.from('turnos').select('*').eq('motorista_id', u.session.user.id).is('fim', null).limit(1)
    setTurno((data?.[0] as Turno) ?? null); setLido(true)
  }, [])
  useEffect(() => { recarregar() }, [recarregar])
  return { turno, lido, recarregar }
}
