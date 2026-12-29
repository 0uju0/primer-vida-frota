import { useState } from 'react'
import readExcelFile from 'read-excel-file/browser'
import { supabase } from '../lib/supabase'
import { fmtReais } from '../lib/util'
import { idCompra, lerRelatorio, prepararLancamentos, viaturasNovas, type Compra, type Folha, type NovaViatura, type ViaturaBase } from '../lib/posto'

const LOTE = 400
export default function ImportarPosto({ aoTerminar }: { aoTerminar: () => void }) {
  const [compras, setCompras] = useState<Compra[]>([]), [novas, setNovas] = useState<(NovaViatura & { usar: boolean })[]>([]), [base, setBase] = useState<ViaturaBase[]>([])
  const [msg, setMsg] = useState(''), [indo, setIndo] = useState(false), [escolhas, setEscolhas] = useState<Record<string, string>>({})
  async function ler(arq?: File) {
    setCompras([]); setEscolhas({}); if (!arq) return setMsg('')
    setMsg('Lendo a planilha…')
    try {
      const folhas = await readExcelFile(arq) as unknown as Folha[], r = lerRelatorio(folhas)
      if (!r.compras.length) return setMsg('Não encontrei abastecimentos. Use o relatório "Consumo por Veículo" do posto, em Excel.')
      const { data, error } = await supabase.from('viaturas').select('id,prefixo,placa')
      if (error) return setMsg('Não foi possível ler as viaturas: ' + error.message)
      setBase(data ?? []); setCompras(r.compras); setNovas(viaturasNovas(r.compras, data ?? [], r.utis).map(v => ({ ...v, usar: true }))); setMsg('')
    } catch { setMsg('Não consegui abrir este arquivo. Ele precisa ser .xlsx.') }
  }
  // A escolha é guardada pelo prefixo porque a viatura nova só ganha número depois de cadastrada.
  const ids = (frota: ViaturaBase[]) => Object.fromEntries(Object.entries(escolhas).flatMap(([k, p]) => { const v = frota.find(x => x.prefixo === p); return v ? [[k, v.id]] : [] }))
  async function importar() {
    setIndo(true); setMsg('Importando…')
    const falha = (m: string) => { setMsg(m); setIndo(false) }
    let frota = base
    const criar = novas.filter(v => v.usar)
    if (criar.length) {
      const { data, error } = await supabase.from('viaturas').insert(criar.map(({ prefixo, placa, tipo }) => ({ prefixo, placa, tipo }))).select('id,prefixo,placa')
      if (error) return falha('As viaturas não foram cadastradas: ' + error.message)
      frota = [...base, ...(data ?? [])]; setBase(frota); setNovas([])
    }
    const todas = prepararLancamentos(compras, frota, ids(frota)), linhas = todas.filter(l => l.viatura_id != null), fora = todas.length - linhas.length; let entraram = 0
    for (let i = 0; i < linhas.length; i += LOTE) {
      const { data, error } = await supabase.from('abastecimentos').upsert(linhas.slice(i, i + LOTE), { onConflict: 'posto,documento,feito_em', ignoreDuplicates: true }).select('id')
      if (error) return falha(`Parou depois de ${entraram} abastecimentos: ${error.message}. Pode importar o mesmo arquivo de novo, nada se repete.`)
      entraram += data?.length ?? 0
    }
    setIndo(false); setCompras([]); setMsg(`${entraram} abastecimentos importados.${linhas.length > entraram ? ` ${linhas.length - entraram} já estavam no sistema ou foram lançados pelo motorista, e não contam duas vezes.` : ''}${fora ? ` ${fora} ficaram de fora, sem viatura.` : ''}`); aoTerminar()
  }
  const frotaPrevia = [...base, ...novas.filter(v => v.usar).map((v, i) => ({ ...v, id: -1 - i }))]
  const previa = compras.length ? prepararLancamentos(compras, frotaPrevia, ids(frotaPrevia)) : [], entram = previa.filter(l => l.viatura_id != null)
  const semViatura = compras.length ? prepararLancamentos(compras, frotaPrevia).filter(l => l.viatura_id == null) : []
  const datas = compras.map(c => c.feito_em.slice(0, 10)).sort(), dia = (d: string) => d.split('-').reverse().join('/')
  return (
    <div className="box"><b>Importar relatório do posto</b>
      <label className="campo">Planilha "Consumo por Veículo" (.xlsx)<input type="file" accept=".xlsx" onChange={e => ler(e.target.files?.[0])} /></label>
      {previa.length > 0 && <>
        <p>{previa.length} abastecimentos de {dia(datas[0])} a {dia(datas[datas.length - 1])}, somando <b>{fmtReais(compras.reduce((s, c) => s + c.valor, 0))}</b>. {entram.filter(l => l.conferir).length} vão ficar marcados para conferir.</p>
        {novas.length > 0 && <><p><b>{novas.length} viaturas ainda não estão no cadastro.</b> Elas entram como "Operando"; depois ajuste a situação na tela Frota.</p>
          <div className="rolar"><table><thead><tr><th>Cadastrar</th><th>Prefixo</th><th>Placa</th><th>Tipo</th><th>Abastecimentos</th></tr></thead><tbody>{novas.map((v, i) => { const muda = (c: Partial<typeof v>) => setNovas(novas.map((x, j) => j === i ? { ...x, ...c } : x)); return <tr key={v.placa}>
            <td><input type="checkbox" aria-label={`Cadastrar ${v.prefixo}`} checked={v.usar} onChange={e => muda({ usar: e.target.checked })} /></td><td>{v.prefixo}</td><td>{v.placa}</td>
            <td><select aria-label={`Tipo de ${v.prefixo}`} value={v.tipo} onChange={e => muda({ tipo: e.target.value as 'basica' | 'uti' })}><option value="basica">Básica</option><option value="uti">UTI móvel</option></select></td><td>{v.compras}</td></tr> })}</tbody></table></div></>}
        {semViatura.length > 0 && <details className="grp"><summary><b>{semViatura.length} sem viatura identificada</b></summary><p className="nota">Escolha a viatura de cada uma. As que ficarem sem escolha não entram agora e podem ser importadas depois, com o mesmo arquivo.</p>
          <div className="rolar"><table><thead><tr><th>Data</th><th>Motorista</th><th>Valor</th><th>No relatório</th><th>Viatura</th></tr></thead><tbody>{semViatura.map(l => <tr key={idCompra(l)}><td>{dia(l.feito_em.slice(0, 10))}</td><td>{l.motorista_nome ?? '—'}</td><td>{fmtReais(l.valor)}</td><td>{l.conferir}</td>
            <td><select aria-label="Viatura" value={escolhas[idCompra(l)] ?? ''} onChange={e => setEscolhas({ ...escolhas, [idCompra(l)]: e.target.value })}><option value="">Deixar de fora</option>{frotaPrevia.map(v => <option key={v.id}>{v.prefixo}</option>)}</select></td></tr>)}</tbody></table></div></details>}
        <button className="p" disabled={indo} onClick={importar}>{indo ? 'Importando…' : `Importar ${entram.length} abastecimentos`}</button></>}
      {msg && <p role="status">{msg}</p>}
      <p className="nota">Pode importar o mesmo arquivo de novo: o que já entrou não se repete.</p></div>)
}
