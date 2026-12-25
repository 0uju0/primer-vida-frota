// Identidade visual. O sistema serve a várias empresas: escolha a marca com a variável VITE_MARCA
// (primervida | neutra). Para um cliente novo, copie um bloco abaixo, ponha o logo em public/marca/
// e crie as cores em src/index.css (bloco [data-marca="..."]).
type Marca = { id: string; nome: string; produto: string; lema: string; apresentacao: string; topicos: string[]; logo: string; logoClara: string }
const MARCAS: Record<string, Marca> = {
  primervida: {
    id: 'primervida', nome: 'Primer Vida', produto: 'Gestão de frota', lema: 'Desde 2008 priorizando vidas.',
    apresentacao: 'Frota, materiais e checklists em um só lugar, do celular do motorista ao painel da diretoria.',
    topicos: ['Frota', 'Checklist', 'Materiais', 'Manutenção', 'Alertas'], logo: '/marca/logo.png', logoClara: '/marca/logo-branca.png',
  },
  neutra: {
    id: 'neutra', nome: 'Sua Empresa', produto: 'Gestão de frota', lema: 'Cada viatura pronta, a cada turno.',
    apresentacao: 'Frota, materiais e checklists em um só lugar, do celular do motorista ao painel da diretoria.',
    topicos: ['Frota', 'Checklist', 'Materiais', 'Manutenção', 'Alertas'], logo: '/marca/neutra-logo.png', logoClara: '/marca/neutra-logo-branca.png',
  },
}
export const marca = MARCAS[import.meta.env.VITE_MARCA as string] ?? MARCAS.primervida
document.documentElement.dataset.marca = marca.id
document.title = `${marca.nome} · ${marca.produto}`
