import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { OCORRENCIAS, type Avaria, type Documento, type OS, type Turno, type Viatura as V } from '../lib/tipos'
import { diasAte, fmtData, fmtNum, fmtReais, STATUS, STATUS_COR } from '../lib/util'
import { Tag, TagPrazo } from '../components/Tag'

type Ab = { valor: number; litros: number | null; km: number | null; feito_em: string }
type Situacao = { status: V['status']; desde: string }
type Fato = { data: string; tipo: string; texto: string }
type Dados = { frota: V[]; docs: Documento[]; os: OS[]; av: Avaria[]; ab: Ab[]; tu: Turno[]; chk: { feito_em: string; perfis: { nome: string } | null }[]; sit: Situacao[]; abertos: { viatura_id: number }[] }
const JANELA_DIAS = 30, DIA = 86400000

/** Parte do tempo em que a viatura esteve operando, nos últimos 30 dias ou desde o primeiro registro. */
function disponibilidade(sit: Situacao[]) {
  if (!sit.length) return null
  const fim = Date.now(), ini = Math.max(fim - JANELA_DIAS * DIA, new Date(sit[0].desde).getTime())
  let op = 0
  sit.forEach((s, i) => { const a = Math.max(new Date(s.desde).getTime(), ini), b = sit[i + 1] ? new Date(sit[i + 1].desde).getTime() : fim; if (s.status === 'operando' && b > a) op += b - a })
  return { pct: fim > ini ? op / (fim - ini) * 100 : 0, dias: (fim - ini) / DIA }
}

export default function Viatura() {
  const id = Number(useParams().id)
  const [d, setD] = useState<Dados | null>(null), [erro, setErro] = useState('')
  useEffect(() => {
    let atual = true
    const ano = new Date(Date.now() - 365 * DIA).toISOString()
    Promise.all([
      supabase.from('viaturas').select('*').order('prefixo'),
      supabase.from('documentos').select('*').eq('viatura_id', id).order('vencimento'),
      supabase.from('ordens_servico').select('*').eq('viatura_id', id).neq('status', 'cancelada').gte('aberta_em', ano).order('aberta_em', { ascending: false }),
      supabase.from('avarias').select('*, perfis(nome)').eq('viatura_id', id).gte('criado_em', ano).order('criado_em', { ascending: false }),
      supabase.from('abastecimentos').select('valor,litros,km,feito_em').eq('viatura_id', id).gte('feito_em', ano).order('km'),
      supabase.from('turnos').select('*, perfis(nome)').eq('viatura_id', id).order('inicio', { ascending: false }).limit(30),
      supabase.from('checklists').select('feito_em, perfis(nome)').eq('viatura_id', id).order('feito_em', { ascending: false }).limit(30),
      supabase.from('viatura_situacoes').select('status,desde').eq('viatura_id', id).order('desde'),
      supabase.from('turnos').select('viatura_id').is('fim', null),
    ]).then(r => {
      if (!atual) return
      setErro(r.find(x => x.error)?.error?.message ?? '')
      const [frota, docs, os, av, ab, tu, chk, sit, abertos] = r.map(x => x.data ?? [])
      setD({ frota, docs, os, av, ab, tu, chk, sit, abertos } as unknown as Dados)
    })
    return () => { atual = false }
  }, [id])
  if (!d) return <p className="nota">Carregando…</p>
  const v = d.frota.find(x => x.id === id)
  if (!v) return <div className="box">{erro || 'Viatura não encontrada.'} <Link to="/frota">Voltar para a frota</Link></div>

  const salvar = async (c: Partial<V>) => { const { error } = await supabase.from('viaturas').update(c).eq('id', id); setErro(error?.message ?? '') }
  const manut = d.os.reduce((s, o) => s + Number(o.custo), 0), comb = d.ab.reduce((s, a) => s + Number(a.valor), 0)
  const kms = [...d.ab.flatMap(a => a.km ?? []), ...d.tu.flatMap(t => [t.km_inicial, t.km_final ?? t.km_inicial])], rodados = kms.length > 1 ? Math.max(...kms) - Math.min(...kms) : 0
  const planejadas = d.os.filter(o => o.tipo === 'preventiva').length, disp = disponibilidade(d.sit)
  const emTurno = d.tu.find(t => !t.fim)
  const reservas = v.status === 'operando' ? [] : d.frota.filter(x => x.id !== id && x.tipo === v.tipo && x.status === 'operando' && !d.abertos.some(t => t.viatura_id === x.id))
  const fatos: Fato[] = [
    ...d.os.map(o => ({ data: o.aberta_em, tipo: o.tipo === 'preventiva' ? 'Manutenção planejada' : 'Manutenção não planejada', texto: `${o.descricao}${Number(o.custo) ? `, ${fmtReais(o.custo)}` : ''}${o.status === 'aberta' ? ' (em aberto)' : ''}` })),
    ...d.av.map(a => ({ data: a.criado_em, tipo: OCORRENCIAS[a.tipo ?? 'avaria'], texto: `${a.descricao}${a.perfis ? `, por ${a.perfis.nome}` : ''}` })),
    ...d.ab.map(a => ({ data: a.feito_em, tipo: 'Abastecimento', texto: `${a.litros ? `${fmtNum(a.litros)} L, ` : ''}${fmtReais(a.valor)}` })),
    ...d.tu.map(t => ({ data: t.inicio, tipo: 'Turno', texto: `${t.perfis?.nome ?? ''}${t.km_final != null ? `, ${fmtNum(t.km_final - t.km_inicial)} km` : t.fim ? '' : ' (em andamento)'}` })),
    ...d.chk.map(c => ({ data: c.feito_em, tipo: 'Checklist', texto: c.perfis?.nome ?? '' })),
  ].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 60)
  return (
    <>
      <p><Link to="/frota">Voltar para a frota</Link></p>
      {erro && <p className="erro" role="alert">Algo não funcionou: {erro}</p>}
      <div className="ficha-topo"><span className="pl">{v.prefixo}</span><Tag cor={STATUS_COR[v.status]}>{STATUS[v.status]}</Tag>
        <span>{v.tipo === 'uti' ? 'UTI móvel' : 'Básica'}{v.placa && `, placa ${v.placa}`}, {fmtNum(v.km_atual)} km</span>{emTurno && <span>Em turno com {emTurno.perfis?.nome}</span>}</div>
      {v.status !== 'operando' && <div className="box urg"><b>Quem pode substituir</b><p>{reservas.length ? <>Do mesmo tipo, operando e sem turno aberto: {reservas.map((r, i) => <span key={r.id}>{i > 0 && ', '}<Link to={`/viatura/${r.id}`}>{r.prefixo}</Link></span>)}.</> : 'Nenhuma viatura do mesmo tipo está livre agora.'}</p></div>}
      <dl className="kpis">
        <div><dt>{disp ? `${Math.round(disp.pct)}%` : '—'}</dt><dd>disponível {disp && disp.dias < JANELA_DIAS - 1 ? `(medindo há ${Math.max(1, Math.round(disp.dias))} ${Math.round(disp.dias) <= 1 ? 'dia' : 'dias'})` : `em ${JANELA_DIAS} dias`}</dd></div>
        <div><dt>{fmtReais(manut)}</dt><dd>manutenção em 12 meses</dd></div>
        <div><dt>{fmtReais(comb)}</dt><dd>combustível em 12 meses</dd></div>
        <div><dt>{rodados ? fmtReais((manut + comb) / rodados) : '—'}</dt><dd>por km{!rodados && ' (falta km rodado)'}</dd></div>
        <div><dt>{d.os.length ? `${planejadas} de ${d.os.length}` : '—'}</dt><dd>manutenções planejadas</dd></div>
      </dl>
      <div className="duas">
        <div className="box"><b>Histórico</b>{fatos.length ? <ul className="agenda">{fatos.map((f, i) => <li key={i}><span className="quando">{new Date(f.data).toLocaleDateString('pt-BR')}</span><span><b>{f.tipo}</b> {f.texto}</span></li>)}</ul> : <p className="nota">Nada registrado ainda.</p>}</div>
        <div className="box"><b>Prazos</b><ul className="lista-local">
          {d.docs.map(x => <li key={x.id}><b>{x.tipo}</b><span>{fmtData(x.vencimento)} <TagPrazo dias={diasAte(x.vencimento)} /></span></li>)}
          </ul>
          <div className="campos"><label className="campo">Modelo e ano<input defaultValue={v.modelo ?? ''} onBlur={e => salvar({ modelo: e.target.value.trim() || null })} /></label>
            <label className="campo">Revisar a cada (km)<input type="number" min={1} defaultValue={v.revisao_intervalo_km ?? ''} onBlur={e => salvar({ revisao_intervalo_km: +e.target.value || null })} /><small>Use o manual do veículo.</small></label></div>
          <div className="campos"><label className="campo">Próxima revisão (km)<input type="number" min={0} defaultValue={v.revisao_km ?? ''} onBlur={e => salvar({ revisao_km: +e.target.value || null })} /></label>
            <label className="campo">Próxima revisão (data)<input type="date" defaultValue={v.revisao_data ?? ''} onBlur={e => salvar({ revisao_data: e.target.value || null })} /></label></div>
          {!d.docs.length && <p className="nota">Nenhum documento cadastrado. Preencha na tela Frota.</p>}</div>
      </div>
    </>)
}
