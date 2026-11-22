import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { API } from './api';
import { Sessao } from './sessao';

/** Rotas de sessão: usam o cookie, não o Bearer, e não podem disparar renovação (loop). */
const ROTAS_DE_SESSAO = ['/auth/login', '/auth/refresh', '/auth/logout'].map((r) => API + r);

/**
 * - Coloca o access token (Bearer) nas chamadas à nossa API (nunca em domínios de terceiros).
 * - Recebeu 401 com token: renova UMA vez e repete a requisição; se a renovação falhar,
 *   encerra a sessão e leva para o login.
 */
export const autenticacaoInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(API) || ROTAS_DE_SESSAO.some((rota) => req.url.startsWith(rota))) {
    return next(req);
  }

  const sessao = inject(Sessao);
  const comToken = (token: string | null): HttpRequest<unknown> =>
    token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(comToken(sessao.tokenAtual())).pipe(
    catchError((erro: unknown) => {
      if (!(erro instanceof HttpErrorResponse) || erro.status !== 401 || !sessao.tokenAtual()) {
        return throwError(() => erro);
      }
      return sessao.renovar().pipe(
        catchError(() => {
          sessao.encerrarExpirada();
          return throwError(() => erro);
        }),
        switchMap((novoToken) => next(comToken(novoToken))),
      );
    }),
  );
};
