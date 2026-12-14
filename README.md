# Primer Vida · Gestão de frota e materiais

Sistema web (PWA) para gestores e motoristas. Front em React + Vite; back no Supabase (banco, login, fotos).

## Rodar no computador
1. `npm install`
2. Copie `.env.example` para `.env` e preencha com a URL e a chave pública do projeto Supabase.
3. Aplique o banco: `supabase db push` (ou cole `supabase/migrations/*.sql` no SQL Editor do Supabase).
4. `npm run dev`

## Situação
| Módulo prometido no orçamento | Banco | Tela |
|---|---|---|
| Login com perfis gestor e motorista | pronto | pronto |
| Checklist por turno, modelo por tipo de viatura, imutável, fila offline | pronto | pronto (fotos sobem quando há internet) |
| Frota, alocação, documentos e vencimentos | pronto | pronto |
| Inventário com lote, validade, mínimo e transferência | pronto | pronto |
| Manutenção: OS, avarias, revisão por km e data | pronto | pronto |
| Abastecimento e consumo | pronto | pronto |
| Rotas planejado x realizado | pronto | pronto |
| Alertas (visão `v_alertas`) e e-mail diário | pronto | tela e envio prontos; falta chave do Resend e agendamento diário |
| Painel | pronto | pronto |
| Relatório mensal em PDF | pronto | pronto (imprimir/salvar PDF) |

O protótipo de referência (`prototipo.html`) mostra o comportamento esperado de cada tela.

## Primeiro acesso
Crie o primeiro usuário em Supabase > Authentication > Users > Add user. O primeiro usuário vira gestor automaticamente; os seguintes entram como motorista.
| Usuários: convite por e-mail, perfil, desativar | pronto | pronto |
