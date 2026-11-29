import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Building2, Ticket } from 'lucide';
import { Icone } from '../../compartilhado/icone';
import { quantidadeDeDigitos } from '../../compartilhado/validadores';
import { API } from '../../core/api';
import { ConvitePendente } from '../../core/convite-pendente';
import { mensagemDeErro } from '../../core/erros';
import { Sessao } from '../../core/sessao';
import { MolduraAcesso } from './moldura-acesso';

/** Para quem tem conta mas ainda não está em nenhuma empresa: criar a própria ou aceitar um convite. */
@Component({
  selector: 'app-bem-vindo',
  imports: [ReactiveFormsModule, MolduraAcesso, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-moldura-acesso [largo]="true" [titulo]="'Olá, ' + (sessao.usuario()?.nome ?? '') + '!'"
                        subtitulo="Para começar, crie sua empresa ou entre na empresa que convidou você.">
      <div class="grid gap-6 md:grid-cols-2">
        <form [formGroup]="empresa" (ngSubmit)="criarEmpresa()" class="cartao space-y-4 p-6" novalidate
              aria-labelledby="titulo-empresa">
          <div class="flex items-center gap-2">
            <app-icone [icone]="iconeEmpresa" class="text-marca-600 dark:text-marca-300" />
            <h2 id="titulo-empresa" class="font-semibold">Criar minha empresa</h2>
          </div>
          <p class="text-sm text-texto-suave">Você será o dono e poderá convidar sua equipe.</p>
          @if (erroEmpresa()) {
            <p class="alerta-erro" role="alert">{{ erroEmpresa() }}</p>
          }
          <div>
            <label for="nome-empresa" class="rotulo">Nome da empresa</label>
            <input id="nome-empresa" formControlName="nome" class="campo" autocomplete="organization"
                   [attr.aria-invalid]="invalido('nome')" />
          </div>
          <div>
            <label for="cnpj" class="rotulo">CNPJ</label>
            <input id="cnpj" formControlName="cnpj" inputmode="numeric" placeholder="00.000.000/0000-00" class="campo"
                   [attr.aria-invalid]="invalido('cnpj')" />
            @if (invalido('cnpj')) { <p class="erro-campo">O CNPJ tem 14 dígitos.</p> }
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label for="email-empresa" class="rotulo">Email</label>
              <input id="email-empresa" type="email" formControlName="email" class="campo"
                     [attr.aria-invalid]="invalido('email')" />
            </div>
            <div>
              <label for="telefone-empresa" class="rotulo">Telefone</label>
              <input id="telefone-empresa" type="tel" formControlName="telefone" inputmode="tel" class="campo"
                     [attr.aria-invalid]="invalido('telefone')" />
            </div>
          </div>
          <button type="submit" class="botao-primario w-full" [disabled]="enviando()">Criar empresa</button>
        </form>

        <form [formGroup]="convite" (ngSubmit)="aceitarConvite()" class="cartao space-y-4 p-6" novalidate
              aria-labelledby="titulo-convite">
          <div class="flex items-center gap-2">
            <app-icone [icone]="iconeConvite" class="text-marca-600 dark:text-marca-300" />
            <h2 id="titulo-convite" class="font-semibold">Tenho um convite</h2>
          </div>
          <p class="text-sm text-texto-suave">Cole o código que o dono da empresa enviou para você. Ele vale por 24 horas.</p>
          @if (erroConvite()) {
            <p class="alerta-erro" role="alert">{{ erroConvite() }}</p>
          }
          <div>
            <label for="codigo" class="rotulo">Código do convite</label>
            <input id="codigo" formControlName="token" class="campo font-mono" autocomplete="off" spellcheck="false" />
          </div>
          <button type="submit" class="botao-secundario w-full" [disabled]="enviando()">Entrar na empresa</button>
        </form>
      </div>

      <p class="mt-8 text-center text-sm">
        <button type="button" class="link" (click)="sessao.sair()">Sair</button>
      </p>
    </app-moldura-acesso>
  `,
})
export class BemVindo {
  protected readonly sessao = inject(Sessao);
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly convitePendente = inject(ConvitePendente);

  protected readonly iconeEmpresa = Building2;
  protected readonly iconeConvite = Ticket;

  protected readonly empresa = this.fb.group({
    nome: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(40)]],
    cnpj: ['', [Validators.required, quantidadeDeDigitos(14)]],
    email: ['', [Validators.required, Validators.email]],
    telefone: ['', [Validators.required, quantidadeDeDigitos(10, 11)]],
  });
  // Veio de um link de convite? O código já aparece preenchido.
  protected readonly convite = this.fb.group({ token: [inject(ConvitePendente).codigo() ?? '', Validators.required] });

  protected readonly enviando = signal(false);
  protected readonly erroEmpresa = signal<string | null>(null);
  protected readonly erroConvite = signal<string | null>(null);

  protected invalido(campo: 'nome' | 'cnpj' | 'email' | 'telefone'): boolean {
    const controle = this.empresa.controls[campo];
    return controle.invalid && (controle.touched || controle.dirty);
  }

  protected async criarEmpresa(): Promise<void> {
    this.empresa.markAllAsTouched();
    if (this.empresa.invalid) return;
    await this.executar(() => this.http.post(`${API}/empresa`, this.empresa.getRawValue()), this.erroEmpresa);
  }

  protected async aceitarConvite(): Promise<void> {
    this.convite.markAllAsTouched();
    if (this.convite.invalid) return;
    const token = this.convite.getRawValue().token.trim();
    await this.executar(() => this.http.post(`${API}/convites/aceitar`, { token }), this.erroConvite);
  }

  private async executar(chamada: () => ReturnType<HttpClient['post']>, erro: typeof this.erroEmpresa): Promise<void> {
    if (this.enviando()) return;
    this.enviando.set(true);
    erro.set(null);
    try {
      await firstValueFrom(chamada());
      await this.sessao.carregarUsuario(); // agora com empresa e cargo
      this.convitePendente.codigo.set(null);
      await this.router.navigateByUrl('/painel');
    } catch (e) {
      erro.set(mensagemDeErro(e));
    } finally {
      this.enviando.set(false);
    }
  }
}
