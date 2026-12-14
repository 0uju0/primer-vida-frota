import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string
// Convite e recuperação de senha chegam com #access_token na URL; guardamos isso antes do roteador mexer no endereço.
export const veioDeLinkDeSenha = /type=(invite|recovery)/.test(location.hash)
export const supabase = createClient(url ?? 'http://localhost', key ?? 'anon')
export const configurado = Boolean(url && key)
