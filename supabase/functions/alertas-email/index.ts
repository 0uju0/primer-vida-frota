import { admin, cors, exigirGestor, json } from '../_shared/comum.ts'

// Envia alertas aos destinatários cadastrados.
// Modo padrão: resumo de todos os alertas (botão da tela de Alertas ou agendamento diário das 7h).
// Modo "criticos" (agendamento a cada 10 min): só os alertas críticos que ainda não foram avisados.
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = admin()
  const segredo = req.headers.get('x-cron-secret')
  const viaCron = segredo ? (await db.rpc('confere_cron', { segredo })).data === true : false
  if (!viaCron && !(await exigirGestor(req))) return json({ erro: 'Não autorizado.' }, 403)

  const chave = Deno.env.get('RESEND_API_KEY'), remetente = Deno.env.get('ALERTAS_REMETENTE') ?? 'Primer Vida Frota <onboarding@resend.dev>'
  if (!chave) return json({ erro: 'Envio de e-mail ainda não configurado (falta RESEND_API_KEY).' }, 500)

  const modo = (await req.json().catch(() => ({})))?.modo
  const [{ data: todos }, { data: dest }] = await Promise.all([
    db.from('v_alertas').select('*').order('nivel', { ascending: false }),
    db.from('alerta_destinatarios').select('email').eq('ativo', true),
  ])
  if (!dest?.length) return json({ enviados: 0, aviso: 'Nenhum destinatário cadastrado.' })
  let al = todos ?? []
  if (modo === 'criticos') {
    const id = (a: { origem: string; prefixo: string; texto: string }) => `${a.origem}|${a.prefixo}|${a.texto}`
    const crit = al.filter(a => a.nivel === 3)
    const { data: novos, error } = await db.rpc('registrar_avisos', { chaves: crit.map(id) })
    if (error) return json({ erro: error.message }, 500)
    al = crit.filter(a => (novos as string[]).includes(id(a)))
    if (!al.length) return json({ enviados: 0, aviso: 'Nenhum alerta crítico novo.' })
  }
  const criticos = (al ?? []).filter(a => a.nivel === 3).length
  const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!))
  const titulo = modo === 'criticos' ? `<p><b>Atenção:</b> novo(s) alerta(s) crítico(s) na frota (${hoje}):</p>` : `<p>Bom dia! Resumo da frota em ${hoje}:</p>`
  const html = `${titulo}<ul>${(al ?? []).slice(0, 30).map(a => `<li>${a.nivel === 3 ? '<b>CRÍTICO</b> · ' : ''}${esc(a.prefixo)}: ${esc(a.texto)}</li>`).join('')}</ul>${(al ?? []).length ? '' : '<p>Nenhuma pendência hoje.</p>'}<p>Veja todos os detalhes no sistema.</p>`
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: remetente, to: dest.map(d => d.email), subject: modo === 'criticos' ? `[Primer Vida] URGENTE: ${al.length} alerta(s) crítico(s)` : `[Primer Vida] ${criticos} alertas críticos e ${(al ?? []).length - criticos} pendências hoje`, html }),
  })
  if (!r.ok) return json({ erro: 'Resend recusou: ' + (await r.text()).slice(0, 300) }, 502)
  return json({ enviados: dest.length })
})
