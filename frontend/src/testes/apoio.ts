import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { autenticacaoInterceptor } from '../app/core/autenticacao.interceptor';
import { Sessao } from '../app/core/sessao';
import type { Usuario } from '../app/core/api';

/** HttpClient falso (HttpTestingController) com o interceptor de verdade. */
export const provedoresHttp = [
  provideHttpClient(withInterceptors([autenticacaoInterceptor])),
  provideHttpClientTesting(),
];

export function usuarioDeTeste(extra: Partial<Usuario> = {}): Usuario {
  return { id: 1, nome: 'Ana', cargo: 'dono', empresa_id: 10, created_at: '', updated_at: '', ...extra };
}

/** Espera os microtasks (promises encadeadas) andarem. */
export async function ticks(n = 5): Promise<void> {
  for (let i = 0; i < n; i++) await Promise.resolve();
}

/** Faz o login completo pela Sessao respondendo às requisições falsas. */
export async function logar(usuario: Usuario = usuarioDeTeste(), token = 'token-1'): Promise<void> {
  const http = TestBed.inject(HttpTestingController);
  const promessa = TestBed.inject(Sessao).entrar('ana@teste.com', 'senha1234');
  http.expectOne('/api/v1/auth/login').flush({ access_token: token, token_type: 'bearer', expires_in: 900 });
  await ticks();
  http.expectOne('/api/v1/usuarios/me').flush(usuario);
  await promessa;
}
