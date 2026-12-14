export const hoje = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }
export const diasAte = (data?: string | null) => data ? Math.round((new Date(data + (data.length === 10 ? 'T00:00' : '')).getTime() - hoje().getTime()) / 86400000) : null
export const fmtData = (data?: string | null) => data ? new Date(data + (data.length === 10 ? 'T00:00' : '')).toLocaleDateString('pt-BR') : '—'
export const fmtNum = (n?: number | null) => n == null ? '—' : Number(n).toLocaleString('pt-BR')
export function nivelPrazo(dias: number | null): [string, string] {
  if (dias == null) return ['—', 'bx']
  if (dias < 0) return ['Vencido', 'al']
  if (dias <= 7) return ['7 dias', 'al']
  if (dias <= 30) return ['30 dias', 'wn']
  if (dias <= 60) return ['60 dias', 'wn']
  if (dias <= 90) return ['90 dias', 'ok']
  return ['Em dia', 'ok']
}
export const STATUS: Record<string, string> = { operando: 'Operando', oficina: 'Oficina', baixada: 'Baixada' }
export const STATUS_COR: Record<string, string> = { operando: 'ok', oficina: 'wn', baixada: 'bx' }
