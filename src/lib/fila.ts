// Fila offline: checklist feito sem internet fica no aparelho e é enviado quando a conexão volta.
import { supabase } from './supabase'

export type ChecklistPendente = {
  viatura_id: number
  turno: 'dia' | 'noite'
  km: number | null
  observacoes: string
  feito_em: string
  respostas: { item: string; ok: boolean; foto_path?: string | null }[]
}
const CHAVE = 'pv_fila_checklists'
const ler = (): ChecklistPendente[] => JSON.parse(localStorage.getItem(CHAVE) || '[]')
const gravar = (f: ChecklistPendente[]) => localStorage.setItem(CHAVE, JSON.stringify(f))

export function pendentes() { return ler().length }

export async function enviarChecklist(c: ChecklistPendente) {
  const { data: u } = await supabase.auth.getUser()
  if (!u.user) throw new Error('Sessão expirada')
  const { respostas, ...cab } = c
  const { data, error } = await supabase.from('checklists').insert({ ...cab, motorista_id: u.user.id }).select('id').single()
  if (error) throw error
  const { error: e2 } = await supabase.from('checklist_respostas').insert(respostas.map(r => ({ ...r, checklist_id: data.id })))
  if (e2) throw e2
}

export async function salvarOuEnfileirar(c: ChecklistPendente): Promise<'enviado' | 'na_fila'> {
  if (!navigator.onLine) { gravar([...ler(), c]); return 'na_fila' }
  try { await enviarChecklist(c); return 'enviado' } catch { gravar([...ler(), c]); return 'na_fila' }
}

export async function sincronizar() {
  const fila = ler(); const resto: ChecklistPendente[] = []
  for (const c of fila) { try { await enviarChecklist(c) } catch { resto.push(c) } }
  gravar(resto); return fila.length - resto.length
}
