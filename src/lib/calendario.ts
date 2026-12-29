import { supabase } from './supabase'
import type { Demanda } from './tipos'

export type Evento = { chave: string; origem: string; id: number; data: string; fim: string; titulo: string; tipo: string; prefixo: string | null; hora: string | null; feita: boolean; demanda?: Demanda }
export const CATEGORIAS: Record<string, string> = { transporte: 'Transporte ou evento', manutencao: 'Oficina e manutenção', documento: 'Documento ou multa', motorista: 'Motorista', parceiro: 'Parceiro', outro: 'Outro' }
/** Categorias que o gestor pode criar à mão; "documento" só entra pelos vencimentos da viatura. */
export const CATEGORIAS_MANUAIS = ['manutencao', 'transporte', 'motorista', 'parceiro', 'outro']

type LinhaCalendario = { origem: string; id: number; data: string; titulo: string; tipo: string; prefixo: string | null }
type DemandaComViatura = Demanda & { viaturas: { prefixo: string } | null }

/** Demandas do gestor e vencimentos automáticos entre duas datas (AAAA-MM-DD), em ordem de data. */
export async function buscarEventos(ini: string, fim: string): Promise<{ eventos: Evento[]; erro: string }> {
  const [auto, dem] = await Promise.all([
    supabase.from('v_calendario').select('*').neq('origem', 'demanda').gte('data', ini).lte('data', fim),
    supabase.from('demandas').select('*, viaturas(prefixo)').neq('status', 'cancelada').lte('inicio', fim).or(`fim.gte.${ini},and(fim.is.null,inicio.gte.${ini})`),
  ])
  const eventos: Evento[] = [
    ...((auto.data ?? []) as LinhaCalendario[]).map(l => ({ ...l, chave: `${l.origem}-${l.id}`, fim: l.data, hora: null, feita: false })),
    ...((dem.data ?? []) as DemandaComViatura[]).map(d => ({ chave: `demanda-${d.id}`, origem: 'demanda', id: d.id, data: d.inicio, fim: d.fim ?? d.inicio, titulo: d.titulo, tipo: d.tipo, prefixo: d.viaturas?.prefixo ?? null, hora: d.hora?.slice(0, 5) ?? null, feita: d.status === 'feita', demanda: d })),
  ]
  eventos.sort((a, b) => a.data.localeCompare(b.data) || (a.hora ?? '').localeCompare(b.hora ?? ''))
  return { eventos, erro: auto.error?.message ?? dem.error?.message ?? '' }
}
