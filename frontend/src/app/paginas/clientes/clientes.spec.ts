import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { HttpTestingController } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Avisos } from '../../compartilhado/avisos';
import { Sessao } from '../../core/sessao';
import { provedoresHttp, ticks, usuarioDeTeste } from '../../../testes/apoio';
import { Cliente } from './clientes.api';
import { ListaClientes } from './lista-clientes';

registerLocaleData(localePt);

const cliente = (id: number, nome = `Cliente ${id}`): Cliente => ({ id, nome, created_at: '2026-11-01T10:00:00Z', updated_at: '' });

describe('Clientes', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...provedoresHttp, provideRouter([]), { provide: LOCALE_ID, useValue: 'pt-BR' }],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  async function abrir(cargo: 'dono' | 'funcionario', itens: Cliente[] = [cliente(1, 'Maria Souza')]) {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ id: 5, cargo }));
    const fixture = TestBed.createComponent(ListaClientes);
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/v1/clientes' && r.method === 'GET').flush(itens);
    await fixture.whenStable();
    return { fixture, html: fixture.nativeElement as HTMLElement };
  }

  function digitar(html: HTMLElement, id: string, valor: string) {
    const campo = html.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event(campo instanceof HTMLSelectElement ? 'change' : 'input'));
  }

  it('lista só nome e data; funcionário não vê o botão de excluir', async () => {
    const { html } = await abrir('funcionario');
    expect(html.querySelector('li')?.textContent).toContain('Maria Souza');
    expect(html.querySelector('li')?.textContent).toContain('Cliente desde 01/11/2026');
    expect(html.querySelector('[aria-label="Excluir Maria Souza"]')).toBeNull();
    expect(html.querySelector('[aria-label="Editar Maria Souza"]')).toBeTruthy();
  });

  it('LGPD: a busca por CPF vai no corpo do POST, nunca na URL', async () => {
    const { fixture, html } = await abrir('dono');
    digitar(html, 'tipo-busca', 'cpf');
    digitar(html, 'termo', '529.982.247-25');
    html.querySelector('form[role="search"]')!.dispatchEvent(new Event('submit'));
    TestBed.tick();
    const req = http.expectOne((r) => r.url === '/api/v1/clientes/busca');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ cpf: '529.982.247-25' });
    expect(req.request.urlWithParams).not.toContain('529');
    req.flush([cliente(1, 'Maria Souza')]);
    await fixture.whenStable();
  });

  it('"só os que eu cadastrei" filtra pelo meu usuário', async () => {
    const { html } = await abrir('funcionario');
    const caixa = html.querySelector<HTMLInputElement>('input[name="meus"]')!;
    caixa.checked = true;
    caixa.dispatchEvent(new Event('change'));
    TestBed.tick();
    const req = http.expectOne((r) => r.url === '/api/v1/clientes');
    expect(req.request.params.get('usuario_id')).toBe('5');
    req.flush([]);
  });

  it('cadastra com todos os campos obrigatórios e recarrega a lista', async () => {
    const { fixture, html } = await abrir('dono', []);
    html.querySelector<HTMLButtonElement>('button.botao-primario')!.click();
    await fixture.whenStable();
    const form = html.querySelector('dialog form')!;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(html.querySelector('dialog')?.textContent).toContain('CPF inválido');

    digitar(html, 'cli-nome', 'João Lima');
    digitar(html, 'cli-email', 'joao@teste.com');
    digitar(html, 'cli-cpf', '529.982.247-25');
    digitar(html, 'cli-telefone', '11912345678');
    form.dispatchEvent(new Event('submit'));
    const req = http.expectOne((r) => r.url === '/api/v1/clientes' && r.method === 'POST');
    expect(req.request.body).toEqual({ nome: 'João Lima', email: 'joao@teste.com', cpf: '529.982.247-25', telefone: '11912345678' });
    req.flush(cliente(2, 'João Lima'), { status: 201, statusText: 'Created' });
    await ticks(10);
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/v1/clientes' && r.method === 'GET').flush([cliente(2, 'João Lima')]);
    expect(TestBed.inject(Avisos).lista()[0].texto).toBe('Cliente João Lima cadastrado.');
  });

  it('edição envia só o que mudou (email/telefone em branco = manter)', async () => {
    const { fixture, html } = await abrir('dono');
    html.querySelector<HTMLButtonElement>('[aria-label="Editar Maria Souza"]')!.click();
    await fixture.whenStable();
    expect(html.querySelector<HTMLInputElement>('#cli-nome')!.value).toBe('Maria Souza');
    expect(html.querySelector<HTMLInputElement>('#cli-email')!.value).toBe('');
    expect(html.querySelector('#cli-cpf')).toBeNull();
    digitar(html, 'cli-telefone', '(11) 98888-7777');
    html.querySelector('dialog form')!.dispatchEvent(new Event('submit'));
    const req = http.expectOne('/api/v1/clientes/1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ telefone: '(11) 98888-7777' });
    req.flush(cliente(1, 'Maria Souza'));
    await ticks(10);
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/v1/clientes' && r.method === 'GET').flush([]);
  });

  it('funcionário editando cliente de outro vê o erro da API no formulário', async () => {
    const { fixture, html } = await abrir('funcionario');
    html.querySelector<HTMLButtonElement>('[aria-label="Editar Maria Souza"]')!.click();
    await fixture.whenStable();
    digitar(html, 'cli-nome', 'Maria S. Souza');
    html.querySelector('dialog form')!.dispatchEvent(new Event('submit'));
    http.expectOne('/api/v1/clientes/1').flush({ detail: 'Você só pode editar seus próprios clientes' }, { status: 403, statusText: 'x' });
    await ticks(10);
    await fixture.whenStable();
    expect(html.querySelector('dialog [role="alert"]')?.textContent).toContain('seus próprios clientes');
  });

  it('excluir cliente com compras mostra que foi anonimizado', async () => {
    const { fixture, html } = await abrir('dono');
    html.querySelector<HTMLButtonElement>('[aria-label="Excluir Maria Souza"]')!.click();
    await fixture.whenStable();
    (Array.from(html.querySelectorAll('dialog button')).find((b) => b.textContent?.trim() === 'Excluir') as HTMLButtonElement).click();
    http.expectOne('/api/v1/clientes/1').flush({ message: 'Cliente possui vendas: dados pessoais anonimizados e cadastro desativado' });
    await ticks(10);
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/v1/clientes' && r.method === 'GET').flush([]);
    expect(TestBed.inject(Avisos).lista()[0].texto).toContain('anonimizados');
  });
});
