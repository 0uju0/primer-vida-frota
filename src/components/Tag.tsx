import { nivelPrazo } from '../lib/util'
export const Tag = ({ cor, children }: { cor: string; children: React.ReactNode }) => <span className={'tag ' + cor}>{children}</span>
export const TagPrazo = ({ dias }: { dias: number | null }) => { const [t, c] = nivelPrazo(dias); return <Tag cor={c}>{t}</Tag> }
