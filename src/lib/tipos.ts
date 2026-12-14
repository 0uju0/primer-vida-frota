export type Local = { id: number; nome: string; tipo: string }
export type Viatura = { id: number; prefixo: string; placa: string | null; tipo: 'basica' | 'uti'; status: 'operando' | 'oficina' | 'baixada'; local_id: number | null; km_atual: number; revisao_km: number | null; revisao_data: string | null }
export type Documento = { id: number; viatura_id: number; tipo: string; vencimento: string }
export type ItemInv = { id: number; viatura_id: number; item: string; lote: string | null; validade: string | null; quantidade: number; minimo: number }
export type OS = { id: number; viatura_id: number; tipo: 'preventiva' | 'corretiva'; descricao: string; aberta_em: string; retorno_previsto: string | null; concluida_em: string | null; custo: number; status: 'aberta' | 'concluida' | 'cancelada'; avaria_id: number | null }
export type Avaria = { id: number; viatura_id: number; descricao: string; impede_uso: boolean; status: string; criado_em: string; foto_path: string | null; perfis?: { nome: string } | null }
export type Alerta = { origem: string; prefixo: string; texto: string; nivel: number }
