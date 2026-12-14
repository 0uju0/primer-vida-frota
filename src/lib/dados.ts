import { useEffect, useState, useCallback } from 'react'
import { supabase } from './supabase'
import type { Viatura } from './tipos'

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
