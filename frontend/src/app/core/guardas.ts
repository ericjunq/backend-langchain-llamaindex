import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';
import { Cargo } from './api';
import { Sessao } from './sessao';

/** Para onde mandar quem já está logado. */
export function inicioDoUsuario(sessao: Sessao, router: Router): UrlTree {
  return router.createUrlTree([sessao.temEmpresa() ? '/painel' : '/bem-vindo']);
}

/** Só caminhos internos (evita "open redirect" para outro site via ?voltar=). */
export function destinoSeguro(voltar: string | null | undefined): string | null {
  return voltar && voltar.startsWith('/') && !voltar.startsWith('//') ? voltar : null;
}

export const exigeLogin: CanActivateFn = (_rota, estado) => {
  const sessao = inject(Sessao);
  if (sessao.autenticado()) return true;
  // Só o caminho vai na URL (nada pessoal).
  return inject(Router).createUrlTree(['/entrar'], { queryParams: { voltar: estado.url } });
};

export const exigeEmpresa: CanActivateFn = () => {
  const sessao = inject(Sessao);
  return sessao.temEmpresa() ? true : inject(Router).createUrlTree(['/bem-vindo']);
};

/** /bem-vindo: logado e ainda sem empresa. */
export const semEmpresa: CanActivateFn = () => {
  const sessao = inject(Sessao);
  const router = inject(Router);
  if (!sessao.autenticado()) return router.createUrlTree(['/entrar']);
  return sessao.temEmpresa() ? router.createUrlTree(['/painel']) : true;
};

/** /entrar e /cadastro: só para quem não está logado. */
export const soVisitante: CanActivateFn = () => {
  const sessao = inject(Sessao);
  return sessao.autenticado() ? inicioDoUsuario(sessao, inject(Router)) : true;
};

/** Esconde telas que o cargo não pode usar (a API também bloqueia: isto é só para a interface). */
export function exigeCargo(...cargos: Cargo[]): CanActivateFn {
  return () => {
    const cargo = inject(Sessao).cargo();
    return cargo !== null && cargos.includes(cargo) ? true : inject(Router).createUrlTree(['/painel']);
  };
}
