import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize, firstValueFrom, map, shareReplay } from 'rxjs';
import { API, TokenResposta, Usuario } from './api';

/**
 * Sessão do usuário.
 *
 * - Access token: SÓ em memória (signal). Nunca em localStorage/sessionStorage (LGPD/segurança:
 *   um script injetado não encontra o token guardado no navegador).
 * - Refresh token: cookie httpOnly gerenciado pelo navegador; este código nunca o vê.
 * - Ao abrir o sistema, `restaurar()` usa o cookie para obter um access token novo.
 * - Renovação "única": várias requisições recebendo 401 ao mesmo tempo disparam UM só refresh
 *   (a API detecta reuso de refresh token e derrubaria todas as sessões).
 */
@Injectable({ providedIn: 'root' })
export class Sessao {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly token = signal<string | null>(null);
  readonly usuario = signal<Usuario | null>(null);

  readonly autenticado = computed(() => this.usuario() !== null);
  readonly cargo = computed(() => this.usuario()?.cargo ?? null);
  readonly temEmpresa = computed(() => this.usuario()?.empresa_id != null);
  /** Dono ou admin: gerenciam produtos, estoque e veem números da empresa. */
  readonly gestor = computed(() => this.cargo() === 'dono' || this.cargo() === 'admin');

  private renovacao: Observable<string> | null = null;
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  tokenAtual(): string | null {
    return this.token();
  }

  async entrar(email: string, senha: string): Promise<void> {
    // O login segue o padrão OAuth2 (formulário "username/password").
    const corpo = new URLSearchParams({ username: email, password: senha }).toString();
    const resposta = await firstValueFrom(this.http.post<TokenResposta>(`${API}/auth/login`, corpo, {
      headers: new HttpHeaders({ 'Content-Type': 'application/x-www-form-urlencoded' }),
    }));
    this.guardarToken(resposta);
    await this.carregarUsuario();
  }

  /** Chamado ao abrir o sistema. Sem cookie válido, simplesmente fica deslogado. */
  async restaurar(): Promise<void> {
    try {
      await firstValueFrom(this.renovar());
      await this.carregarUsuario();
    } catch {
      this.limpar();
    }
  }

  renovar(): Observable<string> {
    if (!this.renovacao) {
      this.renovacao = this.http.post<TokenResposta>(`${API}/auth/refresh`, null).pipe(
        map((resposta) => {
          this.guardarToken(resposta);
          return resposta.access_token;
        }),
        finalize(() => (this.renovacao = null)),
        shareReplay(1),
      );
    }
    return this.renovacao;
  }

  async carregarUsuario(): Promise<void> {
    this.usuario.set(await firstValueFrom(this.http.get<Usuario>(`${API}/usuarios/me`)));
  }

  async sair(): Promise<void> {
    try {
      await firstValueFrom(this.http.post(`${API}/auth/logout`, null)); // apaga o cookie no servidor
    } catch {
      // Mesmo sem resposta da API, a sessão local é encerrada.
    }
    this.limpar();
    await this.router.navigateByUrl('/entrar');
  }

  /** Renovação falhou (cookie vencido, revogado ou sessão comprometida). */
  encerrarExpirada(): void {
    this.limpar();
    void this.router.navigate(['/entrar'], { queryParams: { sessao: 'expirada' } });
  }

  private limpar(): void {
    clearTimeout(this.temporizador);
    this.token.set(null);
    this.usuario.set(null);
  }

  private guardarToken(resposta: TokenResposta): void {
    this.token.set(resposta.access_token);
    clearTimeout(this.temporizador);
    // Renova 1 minuto antes de vencer: o usuário não percebe a troca.
    if (resposta.expires_in > 120) {
      this.temporizador = setTimeout(
        () => this.renovar().subscribe({ error: () => this.encerrarExpirada() }),
        (resposta.expires_in - 60) * 1000,
      );
    }
  }
}
