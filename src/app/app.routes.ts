import { Routes } from '@angular/router';

const rapido = () =>
  import('./funcionalidades/lancamentos/lancamento-rapido-page').then(
    (m) => m.LancamentoRapidoPage,
  );

export const routes: Routes = [
  { path: 'lancar', title: 'Lançar', loadComponent: rapido },
  { path: 'lancar/:id', title: 'Editar lançamento', loadComponent: rapido },
  {
    path: 'mes',
    title: 'Mês',
    loadComponent: () =>
      import('./funcionalidades/lancamentos/lancamentos-page').then((m) => m.LancamentosPage),
  },
  {
    path: 'mais',
    title: 'Mais',
    loadComponent: () => import('./funcionalidades/mais/mais-page').then((m) => m.MaisPage),
  },
  {
    path: 'cartoes',
    title: 'Cartões',
    loadComponent: () =>
      import('./funcionalidades/cartoes/cartoes-page').then((m) => m.CartoesPage),
  },
  {
    path: 'metas',
    title: 'Metas',
    loadComponent: () => import('./funcionalidades/metas/metas-page').then((m) => m.MetasPage),
  },
  {
    path: 'calculadoras',
    title: 'Calculadoras',
    loadComponent: () =>
      import('./funcionalidades/calculadoras/calculadoras-page').then((m) => m.CalculadorasPage),
  },
  {
    path: 'lixeira',
    title: 'Lixeira',
    loadComponent: () =>
      import('./funcionalidades/lixeira/lixeira-page').then((m) => m.LixeiraPage),
  },
  {
    path: 'conferir',
    title: 'Conferir saldo',
    loadComponent: () =>
      import('./funcionalidades/conferir/conferir-page').then((m) => m.ConferirPage),
  },
  {
    path: 'alertas',
    title: 'Alertas',
    loadComponent: () =>
      import('./funcionalidades/alertas/alertas-page').then((m) => m.AlertasPage),
  },
  {
    path: 'projecao',
    title: 'Projeção',
    loadComponent: () =>
      import('./funcionalidades/projecao/projecao-page').then((m) => m.ProjecaoPage),
  },
  {
    path: 'linha',
    title: 'Linha do tempo',
    loadComponent: () =>
      import('./funcionalidades/linha-do-tempo/linha-do-tempo-page').then(
        (m) => m.LinhaDoTempoPage,
      ),
  },
  {
    path: 'planejar',
    title: 'Planejamento',
    loadComponent: () =>
      import('./funcionalidades/planejamento/planejamento-page').then((m) => m.PlanejamentoPage),
  },
  {
    path: 'configuracoes',
    title: 'Configurações',
    loadComponent: () =>
      import('./funcionalidades/configuracoes/configuracoes-page').then((m) => m.ConfiguracoesPage),
  },
  { path: '**', redirectTo: 'lancar' },
];
