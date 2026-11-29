import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Bot, CircleCheck, Clock, SendHorizontal, Trash2 } from 'lucide';
import { Icone } from '../../compartilhado/icone';
import { AcaoNaTela, Conversa } from './conversa';

/** Nomes das ferramentas em linguagem comum (mostrados como "consultou: …"). */
const FERRAMENTAS: Record<string, string> = {
  buscar_produtos: 'produtos', prever_demanda: 'previsão', sugerir_reposicao: 'reposição', resumo_vendas: 'vendas',
  resumo_produtos: 'estoque', ultimas_vendas: 'últimas vendas', buscar_clientes: 'clientes',
  registrar_venda: 'preparar venda', repor_estoque: 'preparar reposição', cancelar_venda: 'preparar cancelamento',
};

const SUGESTOES = ['O que eu preciso comprar?', 'Como foram as vendas este mês?', 'Quais produtos estão abaixo do mínimo?'];

@Component({
  selector: 'app-assistente',
  imports: [DatePipe, FormsModule, Icone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex h-[calc(100dvh-8rem)] flex-col">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-semibold tracking-tight">Assistente</h1>
          <p class="text-sm text-texto-suave">IA local: os dados não saem do servidor. Ela pode errar; nada é alterado sem você confirmar.</p>
        </div>
        @if (conversa.mensagens().length) {
          <button type="button" class="botao-secundario" (click)="conversa.limpar()"><app-icone [icone]="i.limpar" [tamanho]="16" /> Limpar conversa</button>
        }
      </div>

      <div #rolagem class="cartao mt-4 flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite" aria-label="Conversa com o assistente">
        @for (m of conversa.mensagens(); track $index) {
          @if (m.papel === 'usuario') {
            <div class="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-marca-600 px-4 py-2 text-sm whitespace-pre-wrap text-white">{{ m.conteudo }}</div>
          } @else {
            <div class="max-w-[85%] space-y-2">
              <div class="flex gap-2">
                <span class="mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-marca-50 text-marca-600 dark:text-marca-300"><app-icone [icone]="i.robo" [tamanho]="16" /></span>
                <div class="rounded-2xl rounded-bl-sm px-4 py-2 text-sm whitespace-pre-wrap" [class]="m.erro ? 'alerta-erro' : 'bg-fundo'">{{ m.conteudo }}</div>
              </div>
              @if (m.ferramentas?.length) {
                <p class="ml-9 text-xs text-texto-suave">consultou: {{ nomesFerramentas(m.ferramentas!) }}</p>
              }
              @for (acao of m.acoes ?? []; track acao.id) {
                <div class="ml-9 rounded-cartao border-2 p-4 text-sm" [class]="corCartao(acao)" role="group" [attr.aria-label]="'Ação: ' + acao.resumo">
                  @switch (acao.estado) {
                    @case ('pendente') {
                      <p class="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-alerta uppercase">
                        <app-icone [icone]="i.relogio" [tamanho]="14" /> Aguardando sua confirmação
                      </p>
                    }
                    @case ('confirmada') {
                      <p class="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-sucesso uppercase"><app-icone [icone]="i.ok" [tamanho]="14" /> Feito</p>
                    }
                    @case ('cancelada') { <p class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Cancelada</p> }
                    @case ('expirada') { <p class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Expirada</p> }
                    @case ('erro') { <p class="text-xs font-semibold tracking-wide text-perigo uppercase">Não foi possível</p> }
                    @case ('confirmando') { <p class="text-xs font-semibold tracking-wide text-texto-suave uppercase">Executando…</p> }
                  }
                  <p class="mt-1 font-medium">{{ acao.resumo }}</p>
                  @if (acao.detalhe) { <p class="mt-1">{{ acao.detalhe }}</p> }
                  @if (acao.estado === 'pendente' || acao.estado === 'erro') {
                    <div class="mt-3 flex flex-wrap items-center gap-2">
                      <button type="button" class="botao-primario" (click)="conversa.confirmar(acao)">Confirmar</button>
                      <button type="button" class="botao-secundario" (click)="conversa.cancelar(acao)">Cancelar</button>
                      <span class="text-xs text-texto-suave">vale até {{ acao.expires_at | date: 'HH:mm' }}</span>
                    </div>
                  }
                </div>
              }
            </div>
          }
        } @empty {
          <div class="grid h-full place-items-center text-center">
            <div>
              <p class="font-medium">Pergunte sobre vendas, estoque e previsões, ou peça para registrar uma venda.</p>
              <div class="mt-4 flex flex-wrap justify-center gap-2">
                @for (s of sugestoes; track s) {
                  <button type="button" class="rounded-full border border-borda px-3 py-1.5 text-sm hover:bg-fundo" (click)="enviar(s)">{{ s }}</button>
                }
              </div>
            </div>
          </div>
        }
        @if (conversa.pensando()) {
          <p class="flex items-center gap-2 text-sm text-texto-suave" role="status">
            <span class="size-2 animate-pulse rounded-full bg-marca-500"></span> Pensando… (pode levar alguns segundos)
          </p>
        }
      </div>

      <form class="mt-3 flex gap-2" (ngSubmit)="enviar(texto())">
        <label for="mensagem" class="sr-only">Mensagem para o assistente</label>
        <textarea id="mensagem" name="mensagem" rows="1" class="campo resize-none" maxlength="2000"
                  placeholder="Ex.: registra uma venda de 2 cafés no pix"
                  [ngModel]="texto()" (ngModelChange)="texto.set($event)" (keydown.enter)="enviarComEnter($event)"></textarea>
        <button type="submit" class="botao-primario shrink-0" [disabled]="conversa.pensando() || !texto().trim()" aria-label="Enviar">
          <app-icone [icone]="i.enviar" [tamanho]="18" />
        </button>
      </form>
    </div>
  `,
})
export class Assistente {
  protected readonly conversa = inject(Conversa);
  protected readonly texto = signal('');
  protected readonly sugestoes = SUGESTOES;
  protected readonly i = { robo: Bot, ok: CircleCheck, relogio: Clock, enviar: SendHorizontal, limpar: Trash2 };
  private readonly rolagem = viewChild<ElementRef<HTMLElement>>('rolagem');

  constructor() {
    // Mantém a última mensagem visível.
    effect(() => {
      this.conversa.mensagens();
      this.conversa.pensando();
      const el = this.rolagem()?.nativeElement;
      if (el) queueMicrotask(() => (el.scrollTop = el.scrollHeight));
    });
  }

  protected enviar(texto: string): void {
    if (!texto.trim()) return;
    this.texto.set('');
    void this.conversa.enviar(texto);
  }

  /** Enter envia; Shift+Enter quebra a linha. */
  protected enviarComEnter(evento: Event): void {
    const tecla = evento as KeyboardEvent;
    if (tecla.shiftKey) return;
    tecla.preventDefault();
    this.enviar(this.texto());
  }

  protected nomesFerramentas(ferramentas: string[]): string {
    return [...new Set(ferramentas.map((f) => FERRAMENTAS[f] ?? f))].join(', ');
  }

  protected corCartao(acao: AcaoNaTela): string {
    switch (acao.estado) {
      case 'pendente': return 'border-alerta bg-alerta/5';
      case 'confirmada': return 'border-sucesso bg-sucesso/5';
      case 'erro': return 'border-perigo bg-perigo/5';
      default: return 'border-borda bg-fundo';
    }
  }
}
