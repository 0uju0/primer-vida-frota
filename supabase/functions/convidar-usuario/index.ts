import { admin, cors, exigirGestor, json } from '../_shared/comum.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (!(await exigirGestor(req))) return json({ erro: 'Apenas gestores podem convidar.' }, 403)
  const { nome, email, perfil, redirect } = await req.json()
  if (!nome || !email || !['gestor', 'motorista'].includes(perfil)) return json({ erro: 'Dados inválidos.' }, 400)
  const db = admin()
  const { data, error } = await db.auth.admin.inviteUserByEmail(email, { data: { nome }, redirectTo: redirect || undefined })
  if (error) return json({ erro: error.message }, 400)
  // o gatilho cria o perfil como motorista; aqui aplicamos o perfil escolhido
  await db.from('perfis').update({ nome, perfil }).eq('id', data.user.id)
  return json({ ok: true })
})
