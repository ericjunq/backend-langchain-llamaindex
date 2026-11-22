import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { HttpTestingController } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Avisos } from '../../compartilhado/avisos';
import { ConvitePendente } from '../../core/convite-pendente';
import { Sessao } from '../../core/sessao';
import type { Usuario } from '../../core/api';
import { provedoresHttp, ticks, usuarioDeTeste } from '../../../testes/apoio';
import { Convite } from '../acesso/convite';
import { Equipe } from './equipe';

registerLocaleData(localePt);

const membro = (id: number, nome: string, cargo: Usuario['cargo']): Usuario =>
  ({ id, nome, cargo, empresa_id: 10, created_at: '2026-11-01T10:00:00Z', updated_at: '' });

describe('Equipe', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([]), { provide: LOCALE_ID, useValue: 'pt-BR' }] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  const membros = () => http.expectOne((r) => r.url === '/api/v1/empresa/funcionarios' && r.method === 'GET');

  async function abrir(cargo: 'dono' | 'funcionario', id = 1) {
    TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ id, cargo }));
    const fixture = TestBed.createComponent(Equipe);
    TestBed.tick();
    http.expectOne('/api/v1/empresa').flush({ id: 10, nome: 'Loja da Ana', cnpj: '11222333000181' });
    membros().flush([membro(1, 'Ana', 'dono'), membro(2, 'Bruno', 'funcionario')]);
    await fixture.whenStable();
    return { fixture, html: fixture.nativeElement as HTMLElement };
  }

  it('mostra empresa e membros; funcionário só vê os cargos', async () => {
    const { html } = await abrir('funcionario', 2);
    expect(html.textContent).toContain('Loja da Ana · CNPJ 11.222.333/0001-81');
    expect(html.querySelector('select')).toBeNull();
    expect(html.textContent).not.toContain('Convidar pessoa');
    expect(html.textContent).toContain('Funcionário');
  });

  it('dono troca o cargo de um membro (nunca o próprio)', async () => {
    const { html } = await abrir('dono');
    expect(html.querySelector('#cargo-1')).toBeNull();
    const seletor = html.querySelector<HTMLSelectElement>('#cargo-2')!;
    seletor.value = 'admin';
    seletor.dispatchEvent(new Event('change'));
    const req = http.expectOne('/api/v1/empresa/funcionarios/2');
    expect([req.request.method, req.request.body]).toEqual(['PATCH', { cargo: 'admin' }]);
    req.flush(membro(2, 'Bruno', 'admin'));
    await ticks(10);
    TestBed.tick();
    membros().flush([membro(1, 'Ana', 'dono'), membro(2, 'Bruno', 'admin')]);
    expect(TestBed.inject(Avisos).lista()[0].texto).toBe('Bruno agora é Admin.');
  });

  it('remove da equipe com confirmação', async () => {
    const { fixture, html } = await abrir('dono');
    html.querySelector<HTMLButtonElement>('[aria-label="Remover Bruno da equipe"]')!.click();
    await fixture.whenStable();
    (Array.from(html.querySelectorAll('dialog button')).find((b) => b.textContent?.trim() === 'Remover') as HTMLButtonElement).click();
    const req = http.expectOne('/api/v1/empresa/funcionarios/2');
    expect(req.request.method).toBe('DELETE');
    req.flush(membro(2, 'Bruno', null));
    await ticks(10);
    TestBed.tick();
    membros().flush([membro(1, 'Ana', 'dono')]);
    expect(TestBed.inject(Avisos).lista()[0].texto).toBe('Bruno foi removido da equipe.');
  });

  it('convite: o link leva o código no fragmento (#), que não vai ao servidor', async () => {
    const { fixture, html } = await abrir('dono');
    (Array.from(html.querySelectorAll('button')).find((b) => b.textContent?.includes('Convidar pessoa')) as HTMLButtonElement).click();
    http.expectOne('/api/v1/empresa/convites').flush({ token: 'abc_123', expires_at: '2026-11-21T10:00:00-03:00' });
    await ticks(10);
    await fixture.whenStable();
    const link = html.querySelector<HTMLInputElement>('#link-convite')!.value;
    expect(link).toMatch(/\/convite#abc_123$/);
    expect(link).not.toContain('?');
  });
});

describe('Link de convite (/convite#codigo)', () => {
  it('guarda o código em memória, limpa a barra de endereço e segue para o bem-vindo', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    history.replaceState(null, '', '/convite#abc_123');
    TestBed.createComponent(Convite);
    expect(TestBed.inject(ConvitePendente).codigo()).toBe('abc_123');
    expect(location.hash).toBe('');
    expect(navegar).toHaveBeenCalledWith('/bem-vindo', { replaceUrl: true });
  });
});
