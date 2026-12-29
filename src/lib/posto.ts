// Lê o relatório "Consumo por Veículo" do posto (Excel) e aponta o que precisa de conferência.
export type Celula = string | number | boolean | Date | null | undefined
export type Folha = { sheet: string; data: Celula[][] }
export type Compra = { rotulo: string | null; placa: string | null; placaLida: string; feito_em: string; posto: string; motorista_nome: string | null; documento: string; produto: string; litros: number | null; valor: number; km: number | null }
export type ViaturaBase = { id: number; prefixo: string; placa: string | null }
export type NovaViatura = { prefixo: string; placa: string; tipo: 'basica' | 'uti'; compras: number }
export type Lancamento = Omit<Compra, 'rotulo' | 'placa' | 'placaLida'> & { viatura_id: number | null; importado: true; feito_por: null; conferir: string | null }

const KM_MAX = 2_000_000, DESVIO_KM = 2500, MIN_COMPRAS = 10

/** Placa sem espaços e no padrão Mercosul: PPX-2671 e PPX2G71 são o mesmo carro. */
export function placaPadrao(p: unknown) {
  const s = String(p ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (/^[A-Z]{3}\d{4}$/.test(s)) return s.slice(0, 4) + 'ABCDEFGHIJ'[+s[4]] + s.slice(5)
  return /^[A-Z]{3}\d[A-Z]\d{2}$/.test(s) ? s : null
}
/** "AMB. 08", "AMB-8" e "AMB.8" viram "8"; "REMOVIDA" continua igual; rótulo com vários números não serve. */
export function chaveViatura(r: string | null) {
  if (!r) return null
  if (/REMOVIDA/i.test(r)) return 'REMOVIDA'
  const n = r.match(/\d+/g)
  return n?.length === 1 ? String(+n[0]) : null
}
const numero = (c: Celula) => typeof c === 'number' ? c : typeof c === 'string' && c.trim() && !isNaN(+c) ? +c : null

export function lerRelatorio(folhas: Folha[]): { compras: Compra[]; utis: Set<string> } {
  const compras: Compra[] = [], classe = new Map<string, 'uti' | 'basica'>()
  for (const { data } of folhas) {
    const cab = data.findIndex(l => l.some(c => String(c ?? '').trim() === 'Data/Hora'))
    if (cab < 0) continue
    const topo = data[cab], h = topo.findIndex(c => String(c ?? '').trim() === 'Data/Hora')
    const cv = topo.findIndex(c => /^valor/i.test(String(c ?? '').trim())), colUti = topo.findIndex(c => c === 'UTI'), colBas = topo.findIndex(c => c === 'BASICA')
    let rotulo: string | null = null
    for (const l of data.slice(cab + 1)) {
      for (const [col, tipo] of [[colBas, 'basica'], [colUti, 'uti']] as const) if (col > 0 && typeof l[col] === 'number' && l[col] < 100 && Number.isInteger(l[col])) classe.set(String(l[col]), tipo)
      if (h > 1 && l[h - 2]) rotulo = String(l[h - 2]).trim()
      const d = String(l[h] ?? '').match(/(\d\d)\/(\d\d)\/(\d{4}) - (\d\d):(\d\d)/), valor = numero(l[cv])
      if (!d || valor == null) continue
      const produto = String(l[h + 4] ?? '').trim(), litros = produto.match(/DIESEL[^|]*?([\d.]+) L x/i), km = numero(l[h + 6])
      compras.push({ rotulo, placa: placaPadrao(l[h - 1]), placaLida: String(l[h - 1] ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''), feito_em: `${d[3]}-${d[2]}-${d[1]}T${d[4]}:${d[5]}:00-03:00`, posto: String(l[h + 1] ?? 'Posto não informado').trim(), motorista_nome: l[h + 2] ? String(l[h + 2]).trim() : null,
        documento: String(l[h + 3] ?? ''), produto, litros: litros ? +litros[1] : null, valor, km: km != null && km > 1 && km < KM_MAX ? km : null })
    }
  }
  return { compras, utis: new Set([...classe].filter(([, t]) => t === 'uti').map(([k]) => k)) }
}

/** Viaturas do relatório que ainda não estão no cadastro, uma por número, com a placa mais usada. */
export function viaturasNovas(compras: Compra[], cadastradas: ViaturaBase[], utis: Set<string>): NovaViatura[] {
  const temPlaca = new Set(cadastradas.map(v => placaPadrao(v.placa))), temChave = new Set(cadastradas.map(v => chaveViatura(v.prefixo)))
  const porPlaca = new Map<string, Map<string, number>>()
  for (const c of compras) { const k = chaveViatura(c.rotulo); if (!c.placa || !k) continue; const m = porPlaca.get(c.placa) ?? new Map(); m.set(k, (m.get(k) ?? 0) + 1); porPlaca.set(c.placa, m) }
  const melhor = new Map<string, { placa: string; n: number }>()
  for (const [placa, m] of porPlaca) {
    const total = [...m.values()].reduce((s, n) => s + n, 0), [chave] = [...m].sort((a, b) => b[1] - a[1])[0]
    if (total >= MIN_COMPRAS && total > (melhor.get(chave)?.n ?? 0)) melhor.set(chave, { placa, n: total })
  }
  // Grava a placa como o posto mais escreve, sem converter: a viatura pode ainda ter a placa antiga.
  const comoLida = (placa: string) => {
    const n = new Map<string, number>()
    for (const c of compras) if (c.placa === placa) n.set(c.placaLida, (n.get(c.placaLida) ?? 0) + 1)
    return [...n].sort((a, b) => b[1] - a[1])[0][0]
  }
  return [...melhor].filter(([k, { placa }]) => !temPlaca.has(placa) && !temChave.has(k))
    .map(([k, { placa, n }]) => ({ prefixo: k === 'REMOVIDA' ? 'AMB-REMOVIDA' : `AMB-${k.padStart(2, '0')}`, placa: comoLida(placa), tipo: utis.has(k) ? 'uti' as const : 'basica' as const, compras: n }))
    .sort((a, b) => a.prefixo.localeCompare(b.prefixo))
}

export const idCompra = (c: Pick<Compra, 'posto' | 'documento' | 'feito_em'>) => `${c.posto}|${c.documento}|${c.feito_em}`

/** "escolhas" traz a viatura indicada pelo gestor para as compras que o relatório não identifica. */
export function prepararLancamentos(compras: Compra[], cadastradas: ViaturaBase[], escolhas: Record<string, number> = {}): Lancamento[] {
  const porPlaca = new Map(cadastradas.map(v => [placaPadrao(v.placa), v])), porChave = new Map(cadastradas.map(v => [chaveViatura(v.prefixo), v]))
  const linhas = compras.map(({ rotulo, placa, placaLida, ...c }) => {
    const k = chaveViatura(rotulo), pelaPlaca = placa ? porPlaca.get(placa) : undefined, peloRotulo = k ? porChave.get(k) : undefined, escolhida = cadastradas.find(x => x.id === escolhas[idCompra(c)]), v = pelaPlaca ?? peloRotulo ?? escolhida
    const avisos: string[] = []
    if (!v) avisos.push(`viatura não identificada (${[placaLida, rotulo].filter(Boolean).join(', ') || 'sem placa'})`)
    else if (pelaPlaca && peloRotulo && pelaPlaca.id !== peloRotulo.id) avisos.push(`placa de ${pelaPlaca.prefixo}, mas a planilha põe em ${peloRotulo.prefixo}`)
    return { ...c, viatura_id: v?.id ?? null, avisos }
  })
  // Km fora do padrão da própria viatura é erro de digitação no posto: descarta o km e mantém a compra.
  const grupos = Map.groupBy(linhas.filter(l => l.viatura_id != null), l => l.viatura_id)
  for (const g of grupos.values()) {
    g.sort((a, b) => a.feito_em.localeCompare(b.feito_em))
    const com = g.filter(l => l.km != null), kms = com.map(l => l.km!)
    com.forEach((l, i) => { const viz = kms.slice(Math.max(0, i - 4), i + 5).sort((a, b) => a - b); if (Math.abs(kms[i] - viz[Math.floor(viz.length / 2)]) > DESVIO_KM) l.km = null })
  }
  return linhas.map(({ avisos, ...l }) => {
    if (l.viatura_id != null && l.km == null && l.litros != null) avisos.push('km ausente ou fora do padrão')
    return { ...l, importado: true, feito_por: null, conferir: avisos.join('; ') || null }
  })
}
