import type { Alerta } from './tipos'

// Junta os avisos repetidos "checklist do dia pendente" em uma linha só e põe os mais graves primeiro.
export function agrupar(al: Alerta[]): Alerta[] {
  const pend = al.filter(a => a.origem === 'checklist'), resto = al.filter(a => a.origem !== 'checklist')
  if (pend.length) resto.push({ origem: 'checklist', prefixo: `${pend.length} ${pend.length === 1 ? 'viatura' : 'viaturas'}`, texto: `sem checklist hoje: ${pend.map(a => a.prefixo).join(', ')}`, nivel: 2 })
  return resto.sort((a, b) => b.nivel - a.nivel)
}
