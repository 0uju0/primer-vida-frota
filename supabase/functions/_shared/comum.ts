import { createClient } from 'npm:@supabase/supabase-js@2'

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
export const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

// Confere se quem chamou é um gestor ativo, usando o token da sessão dele.
export async function exigirGestor(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
  if (!token) return null
  const db = admin()
  const { data: u } = await db.auth.getUser(token)
  if (!u.user) return null
  const { data: p } = await db.from('perfis').select('perfil, ativo').eq('id', u.user.id).single()
  return p?.perfil === 'gestor' && p.ativo ? u.user : null
}
