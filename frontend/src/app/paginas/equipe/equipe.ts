import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DOCUMENT, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Copy, Ticket, UserMinus } from 'lucide';
import { Avisos } from '../../compartilhado/avisos';
import { Dialogo } from '../../compartilhado/dialogo';
import { Icone } from '../../compartilhado/icone';
import { Paginacao, TAMANHO_PAGINA, paramsDaPagina } from '../../compartilhado/paginacao';
import { API, Cargo, Usuario } from '../../core/api';
import { mensagemDeErro } from '../../core/erros';
import { Sessao } from '../../core/sessao';

interface Empresa {
  id: number;
  nome: string;
  cnpj: string;
}

interface Convite {
  token: string;
  expires_at: string;
}

const ROTULO_CARGO: Record<Cargo, string> = { dono: 'Dono', admin: 'Admin', funcionario: 'Funcionário' };

@Component({
  selector: 'app-equipe',
  imports: [DatePipe, FormsModule, Icone, Dialogo, Paginacao],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">Equipe</h1>
        @if (empresa.value(); as e) {
          <p class="mt-1 text-sm text-texto-suave">{{ e.nome }} · CNPJ {{ cnpjFormatado(e.cnpj) }}</p>
        }
      </div>
      @if (dono()) {
        <div class="flex gap-2">
          <button type="button" class="botao-secundario" (click)="abrirEmpresa()">Contatos da empresa</button>
          <button type="button" class="botao-primario" [disabled]="salvando()" (click)="gerarConvite()">
            <app-icone [icone]="i.convite" [tamanho]="16" /> Convidar pessoa
          </button>
        </div>
      }
    </div>

    @if (membros.error()) {
      <div class="alerta-erro mt-6 flex items-center justify-between gap-3" role="alert">
        <span>{{ erro() }}</span>
        <button type="button" class="botao-secundario" (click)="membros.reload()">Tentar novamente</button>
      </div>
    } @else {
      <div class="cartao mt-6 overflow-hidden" [attr.aria-busy]="membros.isLoading()">
        <ul class="divide-y divide-borda">
          @for (m of itens(); track m.id) {
            <li class="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div class="min-w-0">
                <p class="truncate font-medium">{{ m.nome }} @if (m.id === eu()) { <span class="text-xs text-texto-suave">(você)</span> }</p>
                <p class="text-xs text-texto-suave">Conta criada em {{ m.created_at | date: 'dd/MM/yyyy' }}</p>
              </div>
              @if (podeGerenciar(m)) {
                <div class="flex items-center gap-2">
                  <label class="sr-only" [for]="'cargo-' + m.id">Cargo de {{ m.nome }}</label>
                  <select [id]="'cargo-' + m.id" class="campo w-40 py-1.5" [ngModel]="m.cargo" (ngModelChange)="mudarCargo(m, $event)" [disabled]="salvando()">
                    <option value="funcionario">Funcionário</option>
                    <option value="admin">Admin</option>
                  </select>
                  <button type="button" class="rounded-md p-2 text-texto-suave hover:bg-perigo/10 hover:text-perigo"
                          [attr.aria-label]="'Remover ' + m.nome + ' da equipe'" title="Remover da equipe" (click)="paraRemover.set(m)">
                    <app-icone [icone]="i.remover" [tamanho]="16" />
                  </button>
                </div>
              } @else {
                <span class="rounded-full bg-marca-50 px-2.5 py-1 text-xs font-medium text-marca-700">{{ rotulo(m.cargo) }}</span>
              }
            </li>
          }
        </ul>
      </div>
      <div class="mt-4">
        <app-paginacao [pagina]="pagina()" [temProxima]="temProxima()" (mudar)="pagina.set($event)" />
      </div>
    }

    @if (dono()) {
      <p class="mt-6 text-xs text-texto-suave">
        <strong>Admin</strong> gerencia produtos, estoque, clientes e vê relatórios e previsões.
        <strong>Funcionário</strong> registra vendas e clientes e vê só as próprias vendas.
      </p>
    }

    <app-dialogo [aberto]="!!convite()" titulo="Convite criado" (fechar)="convite.set(null)">
      <p class="text-sm text-texto-suave">Envie este link para a pessoa. Ele vale <strong class="text-texto">uma única vez</strong>
        até {{ convite()?.expires_at | date: 'dd/MM HH:mm' }}. Quem tiver o link entra na sua empresa, então envie só para quem vai trabalhar com você.</p>
      <label for="link-convite" class="rotulo mt-4">Link do convite</label>
      <div class="flex gap-2">
        <input id="link-convite" class="campo font-mono text-xs" readonly [value]="linkConvite()" (focus)="$any($event.target).select()" />
        <button type="button" class="botao-secundario shrink-0" (click)="copiar()"><app-icone [icone]="i.copiar" [tamanho]="16" /> Copiar</button>
      </div>
      <p class="mt-2 text-xs text-texto-suave">Ou passe só o código: <span class="font-mono">{{ convite()?.token }}</span></p>
      <div class="mt-6 flex justify-end"><button type="button" class="botao-primario" (click)="convite.set(null)">Pronto</button></div>
    </app-dialogo>

    <app-dialogo [aberto]="!!paraRemover()" titulo="Remover da equipe?" (fechar)="paraRemover.set(null)">
      <p class="text-sm text-texto-suave"><strong class="text-texto">{{ paraRemover()?.nome }}</strong> perde o acesso à empresa na hora.
        A conta da pessoa continua existindo, e as vendas que ela registrou ficam no histórico.</p>
      <div class="mt-6 flex justify-end gap-2">
        <button type="button" class="botao-secundario" (click)="paraRemover.set(null)">Cancelar</button>
        <button type="button" class="botao bg-perigo text-white hover:bg-perigo/90" [disabled]="salvando()" (click)="remover()">Remover</button>
      </div>
    </app-dialogo>

    <app-dialogo [aberto]="editandoEmpresa()" titulo="Contatos da empresa" (fechar)="editandoEmpresa.set(false)">
      <form (ngSubmit)="salvarEmpresa()" class="space-y-4">
        <p class="text-xs text-texto-suave">Preencha só o que quiser trocar.</p>
        <div>
          <label for="emp-email" class="rotulo">Novo email</label>
          <input id="emp-email" name="email" type="email" class="campo" [ngModel]="emailEmpresa()" (ngModelChange)="emailEmpresa.set($event)" />
        </div>
        <div>
          <label for="emp-telefone" class="rotulo">Novo telefone</label>
          <input id="emp-telefone" name="telefone" type="tel" class="campo" [ngModel]="telefoneEmpresa()" (ngModelChange)="telefoneEmpresa.set($event)" />
        </div>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" class="botao-secundario" (click)="editandoEmpresa.set(false)">Cancelar</button>
          <button type="submit" class="botao-primario" [disabled]="salvando() || (!emailEmpresa().trim() && !telefoneEmpresa().trim())">Salvar</button>
        </div>
      </form>
    </app-dialogo>
  `,
})
export class Equipe {
  private readonly sessao = inject(Sessao);
  private readonly http = inject(HttpClient);
  private readonly avisos = inject(Avisos);
  private readonly documento = inject(DOCUMENT);

  protected readonly i = { convite: Ticket, remover: UserMinus, copiar: Copy };
  protected readonly dono = computed(() => this.sessao.cargo() === 'dono');
  protected readonly eu = computed(() => this.sessao.usuario()?.id);

  protected readonly empresa = httpResource<Empresa>(() => `${API}/empresa`);
  protected readonly pagina = signal(1);
  protected readonly membros = httpResource<Usuario[]>(() => ({ url: `${API}/empresa/funcionarios`, params: paramsDaPagina(this.pagina()) }));
  protected readonly itens = computed(() => (this.membros.value() ?? []).slice(0, TAMANHO_PAGINA));
  protected readonly temProxima = computed(() => (this.membros.value()?.length ?? 0) > TAMANHO_PAGINA);
  protected readonly erro = computed(() => mensagemDeErro(this.membros.error(), 'Não foi possível carregar a equipe.'));

  protected readonly convite = signal<Convite | null>(null);
  protected readonly linkConvite = computed(() => {
    const c = this.convite();
    // Código no fragmento (#): não vai ao servidor nem aos logs quando a pessoa abrir o link.
    return c ? `${this.documento.location.origin}/convite#${encodeURIComponent(c.token)}` : '';
  });
  protected readonly paraRemover = signal<Usuario | null>(null);
  protected readonly editandoEmpresa = signal(false);
  protected readonly emailEmpresa = signal('');
  protected readonly telefoneEmpresa = signal('');
  protected readonly salvando = signal(false);

  protected rotulo(cargo: Cargo | null): string {
    return cargo ? ROTULO_CARGO[cargo] : '—';
  }

  protected cnpjFormatado(cnpj: string): string {
    return cnpj.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  }

  /** Só o dono gerencia, e nunca a si mesmo nem outro dono (regra da API). */
  protected podeGerenciar(m: Usuario): boolean {
    return this.dono() && m.id !== this.eu() && m.cargo !== 'dono';
  }

  protected async gerarConvite(): Promise<void> {
    await this.executar(async () => {
      this.convite.set(await firstValueFrom(this.http.post<Convite>(`${API}/empresa/convites`, null)));
    }, false);
  }

  protected async copiar(): Promise<void> {
    try {
      await this.documento.defaultView?.navigator.clipboard.writeText(this.linkConvite());
      this.avisos.mostrar('Link copiado.');
    } catch {
      this.avisos.mostrar('Não foi possível copiar: selecione o link e copie manualmente.', 'erro');
    }
  }

  protected async mudarCargo(m: Usuario, cargo: Cargo): Promise<void> {
    if (cargo === m.cargo) return;
    await this.executar(async () => {
      await firstValueFrom(this.http.patch(`${API}/empresa/funcionarios/${m.id}`, { cargo }));
      this.avisos.mostrar(`${m.nome} agora é ${ROTULO_CARGO[cargo]}.`);
    });
  }

  protected async remover(): Promise<void> {
    const m = this.paraRemover();
    if (!m) return;
    await this.executar(async () => {
      await firstValueFrom(this.http.delete(`${API}/empresa/funcionarios/${m.id}`));
      this.avisos.mostrar(`${m.nome} foi removido da equipe.`);
      this.paraRemover.set(null);
    });
  }

  protected abrirEmpresa(): void {
    this.emailEmpresa.set('');
    this.telefoneEmpresa.set('');
    this.editandoEmpresa.set(true);
  }

  protected async salvarEmpresa(): Promise<void> {
    const corpo: Record<string, string> = {};
    if (this.emailEmpresa().trim()) corpo['email'] = this.emailEmpresa().trim();
    if (this.telefoneEmpresa().trim()) corpo['telefone'] = this.telefoneEmpresa().trim();
    if (!Object.keys(corpo).length) return;
    await this.executar(async () => {
      await firstValueFrom(this.http.patch(`${API}/empresa`, corpo));
      this.avisos.mostrar('Contatos da empresa atualizados.');
      this.editandoEmpresa.set(false);
    }, false);
  }

  private async executar(acao: () => Promise<void>, recarregar = true): Promise<void> {
    this.salvando.set(true);
    try {
      await acao();
    } catch (e) {
      this.avisos.mostrar(mensagemDeErro(e), 'erro');
    } finally {
      this.salvando.set(false);
      // Recarrega também no erro: o seletor de cargo volta ao valor real.
      if (recarregar) this.membros.reload();
    }
  }
}
