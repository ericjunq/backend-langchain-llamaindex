import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { mensagemDeErro } from '../../core/erros';
import { destinoSeguro, inicioDoUsuario } from '../../core/guardas';
import { Sessao } from '../../core/sessao';
import { MolduraAcesso } from './moldura-acesso';

@Component({
  selector: 'app-entrar',
  imports: [ReactiveFormsModule, RouterLink, MolduraAcesso],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-moldura-acesso titulo="Entrar" subtitulo="Acesse o sistema da sua empresa">
      <form [formGroup]="form" (ngSubmit)="enviar()" class="cartao space-y-5 p-6 sm:p-8" novalidate>
        @if (sessao() === 'expirada') {
          <p class="alerta-info" role="status">Sua sessão expirou. Entre novamente.</p>
        }
        @if (erro()) {
          <p class="alerta-erro" role="alert">{{ erro() }}</p>
        }

        <div>
          <label for="email" class="rotulo">Email</label>
          <input id="email" type="email" formControlName="email" autocomplete="email" class="campo"
                 [attr.aria-invalid]="invalido('email')" aria-describedby="erro-email" />
          @if (invalido('email')) {
            <p id="erro-email" class="erro-campo">Informe um email válido.</p>
          }
        </div>

        <div>
          <label for="senha" class="rotulo">Senha</label>
          <input id="senha" type="password" formControlName="senha" autocomplete="current-password" class="campo"
                 [attr.aria-invalid]="invalido('senha')" aria-describedby="erro-senha" />
          @if (invalido('senha')) {
            <p id="erro-senha" class="erro-campo">Informe sua senha.</p>
          }
        </div>

        <button type="submit" class="botao-primario w-full" [disabled]="enviando()">
          {{ enviando() ? 'Entrando…' : 'Entrar' }}
        </button>

        <p class="text-center text-sm text-texto-suave">
          Ainda não tem conta? <a routerLink="/cadastro" class="link">Criar conta</a>
        </p>
      </form>
    </app-moldura-acesso>
  `,
})
export class Entrar {
  /** Query params (?voltar=/vendas, ?sessao=expirada), via withComponentInputBinding. */
  readonly voltar = input<string>();
  readonly sessao = input<string>();

  private readonly sessaoUsuario = inject(Sessao);
  private readonly router = inject(Router);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', Validators.required],
  });
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected invalido(campo: 'email' | 'senha'): boolean {
    const controle = this.form.controls[campo];
    return controle.invalid && (controle.touched || controle.dirty);
  }

  protected async enviar(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.enviando()) return;
    this.enviando.set(true);
    this.erro.set(null);
    try {
      const { email, senha } = this.form.getRawValue();
      await this.sessaoUsuario.entrar(email, senha);
      const destino = destinoSeguro(this.voltar());
      await this.router.navigateByUrl(destino ?? inicioDoUsuario(this.sessaoUsuario, this.router));
    } catch (e) {
      this.erro.set(mensagemDeErro(e, 'Não foi possível entrar.'));
      this.form.controls.senha.reset();
    } finally {
      this.enviando.set(false);
    }
  }
}
