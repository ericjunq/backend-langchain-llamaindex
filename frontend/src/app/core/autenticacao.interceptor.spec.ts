import { HttpClient } from '@angular/common/http';
import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Sessao } from './sessao';
import { logar, provedoresHttp } from '../../testes/apoio';

describe('autenticacaoInterceptor', () => {
  let http: HttpTestingController;
  let cliente: HttpClient;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    cliente = TestBed.inject(HttpClient);
    await logar(undefined, 'velho');
  });
  afterEach(() => http.verify());

  it('põe o Bearer só nas chamadas à nossa API', () => {
    cliente.get('/api/v1/produtos').subscribe();
    cliente.get('https://exemplo.com/dados').subscribe();
    expect(http.expectOne('/api/v1/produtos').request.headers.get('Authorization')).toBe('Bearer velho');
    expect(http.expectOne('https://exemplo.com/dados').request.headers.has('Authorization')).toBe(false);
  });

  it('com 401, renova UMA vez para várias requisições e repete cada uma com o token novo', () => {
    const respostas: unknown[] = [];
    cliente.get('/api/v1/produtos').subscribe((r) => respostas.push(r));
    cliente.get('/api/v1/clientes').subscribe((r) => respostas.push(r));
    http.expectOne('/api/v1/produtos').flush({}, { status: 401, statusText: 'x' });
    http.expectOne('/api/v1/clientes').flush({}, { status: 401, statusText: 'x' });

    http.expectOne('/api/v1/auth/refresh').flush({ access_token: 'novo', token_type: 'bearer', expires_in: 900 });

    const repetidas = [http.expectOne('/api/v1/produtos'), http.expectOne('/api/v1/clientes')];
    for (const req of repetidas) {
      expect(req.request.headers.get('Authorization')).toBe('Bearer novo');
      req.flush(['ok']);
    }
    expect(respostas).toEqual([['ok'], ['ok']]);
  });

  it('se a renovação falhar, encerra a sessão e leva ao login', () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    let erro: unknown;
    cliente.get('/api/v1/produtos').subscribe({ error: (e) => (erro = e) });
    http.expectOne('/api/v1/produtos').flush({}, { status: 401, statusText: 'x' });
    http.expectOne('/api/v1/auth/refresh').flush({ detail: 'Sessão comprometida' }, { status: 401, statusText: 'x' });

    expect(erro).toBeTruthy();
    expect(TestBed.inject(Sessao).autenticado()).toBe(false);
    expect(navegar).toHaveBeenCalledWith(['/entrar'], { queryParams: { sessao: 'expirada' } });
  });

  it('erros que não são 401 passam direto (sem renovar)', () => {
    let status = 0;
    cliente.get('/api/v1/produtos').subscribe({ error: (e) => (status = e.status) });
    http.expectOne('/api/v1/produtos').flush({}, { status: 403, statusText: 'x' });
    expect(status).toBe(403);
    http.expectNone('/api/v1/auth/refresh');
  });
});
