import { admin, cors, exigirGestor, json } from '../_shared/comum.ts'

// Cadastra a pessoa e devolve um código de acesso de uso único, que o gestor manda por WhatsApp.
// Com { id }, gera um código novo para quem já está cadastrado. Nada é enviado por e-mail.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (!(await exigirGestor(req))) return json({ erro: 'Apenas gestores podem liberar acesso.' }, 403)
  const { id, nome, email, perfil } = await req.json()
  const db = admin()

  if (id) {
    const [{ data: u }, { data: p }] = await Promise.all([db.auth.admin.getUserById(id), db.from('perfis').select('perfil, ativo').eq('id', id).single()])
    if (!u.user?.email || !p) return json({ erro: 'Pessoa não encontrada.' }, 404)
    if (!p.ativo) return json({ erro: 'Esta pessoa está sem acesso. Marque "ativo" antes.' }, 400)
    // Um gestor não pode entrar na conta de outro gestor que já usa o sistema.
    if (p.perfil === 'gestor' && u.user.last_sign_in_at) return json({ erro: 'Este gestor já usa o sistema e só ele pode trocar a própria senha.' }, 403)
    const { data, error } = await db.auth.admin.generateLink({ type: 'recovery', email: u.user.email })
    if (error) return json({ erro: error.message }, 400)
    return json({ ok: true, tipo: 'recovery', codigo: data.properties.hashed_token })
  }

  if (!nome || !email || !['gestor', 'motorista'].includes(perfil)) return json({ erro: 'Dados inválidos.' }, 400)
  const { data, error } = await db.auth.admin.generateLink({ type: 'invite', email, options: { data: { nome } } })
  if (error) return json({ erro: error.message }, 400)
  // o gatilho cria o perfil sem acesso; aqui aplicamos o perfil escolhido e liberamos
  const { error: e2 } = await db.from('perfis').update({ nome, perfil, ativo: true }).eq('id', data.user.id)
  if (e2) return json({ erro: e2.message }, 500)
  return json({ ok: true, tipo: 'invite', codigo: data.properties.hashed_token })
})
