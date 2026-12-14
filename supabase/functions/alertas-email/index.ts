import { admin, cors, exigirGestor, json } from '../_shared/comum.ts'

// Envia o resumo de alertas aos destinatários cadastrados.
// Chamada pelo botão da tela de Alertas (gestor logado) ou pelo agendamento diário (cabeçalho x-cron-secret).
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = admin()
  const segredo = req.headers.get('x-cron-secret')
  const viaCron = segredo ? (await db.rpc('confere_cron', { segredo })).data === true : false
  if (!viaCron && !(await exigirGestor(req))) return json({ erro: 'Não autorizado.' }, 403)

  const chave = Deno.env.get('RESEND_API_KEY'), remetente = Deno.env.get('ALERTAS_REMETENTE') ?? 'Primer Vida Frota <onboarding@resend.dev>'
  if (!chave) return json({ erro: 'Envio de e-mail ainda não configurado (falta RESEND_API_KEY).' }, 500)

  const [{ data: al }, { data: dest }] = await Promise.all([
    db.from('v_alertas').select('*').order('nivel', { ascending: false }),
    db.from('alerta_destinatarios').select('email').eq('ativo', true),
  ])
  if (!dest?.length) return json({ enviados: 0, aviso: 'Nenhum destinatário cadastrado.' })
  const criticos = (al ?? []).filter(a => a.nivel === 3).length
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))
  const html = `<p>Bom dia! Resumo da frota em ${hoje}:</p><ul>${(al ?? []).slice(0, 30).map(a => `<li>${a.nivel === 3 ? '<b>CRÍTICO</b> · ' : ''}${esc(a.prefixo)}: ${esc(a.texto)}</li>`).join('')}</ul>${(al ?? []).length ? '' : '<p>Nenhuma pendência hoje.</p>'}<p>Veja todos os detalhes no sistema.</p>`
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: remetente, to: dest.map(d => d.email), subject: `[Primer Vida] ${criticos} alertas críticos e ${(al ?? []).length - criticos} pendências hoje`, html }),
  })
  if (!r.ok) return json({ erro: 'Resend recusou: ' + (await r.text()).slice(0, 300) }, 502)
  return json({ enviados: dest.length })
})
