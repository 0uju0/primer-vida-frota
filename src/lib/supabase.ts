import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string
// Convite e recuperação de senha chegam com #access_token na URL; guardamos isso antes do roteador mexer no endereço.
export const veioDeLinkDeSenha = /type=(invite|recovery)/.test(location.hash)
// Link de acesso gerado pelo gestor: /#/entrar/<tipo>/<código>
const acesso = location.hash.match(/^#\/entrar\/(invite|recovery)\/([\w-]+)$/)
export const linkDeAcesso = acesso ? { tipo: acesso[1] as 'invite' | 'recovery', codigo: acesso[2] } : null
export const supabase = createClient(url ?? 'http://localhost', key ?? 'anon')
export const configurado = Boolean(url && key)
