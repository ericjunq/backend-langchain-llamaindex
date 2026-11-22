import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Sessao } from './sessao';
import { logar, provedoresHttp, ticks, usuarioDeTeste } from '../../testes/apoio';

describe('Sessao', () => {
  let http: HttpTestingController;
  let sessao: Sessao;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    sessao = TestBed.inject(Sessao);
  });
  afterEach(() => http.verify());

  it('entra com formulário OAuth2, guarda o token só em memória e carrega o usuário', async () => {
    const promessa = sessao.entrar('ana@teste.com', 'senha1234');
    const login = http.expectOne('/api/v1/auth/login');
    expect(login.request.headers.get('Content-Type')).toBe('application/x-www-form-urlencoded');
    expect(login.request.body).toBe('username=ana%40teste.com&password=senha1234');
    login.flush({ access_token: 'abc', token_type: 'bearer', expires_in: 900 });
    await ticks();
    const me = http.expectOne('/api/v1/usuarios/me');
    expect(me.request.headers.get('Authorization')).toBe('Bearer abc');
    me.flush(usuarioDeTeste());
    await promessa;

    expect(sessao.autenticado()).toBe(true);
    expect(sessao.cargo()).toBe('dono');
    expect(localStorage.length + sessionStorage.length).toBe(0); // nada guardado no navegador
  });

  it('renovação única: várias chamadas ao mesmo tempo geram um só refresh', () => {
    const tokens: string[] = [];
    sessao.renovar().subscribe((t) => tokens.push(t));
    sessao.renovar().subscribe((t) => tokens.push(t));
    http.expectOne('/api/v1/auth/refresh').flush({ access_token: 'novo', token_type: 'bearer', expires_in: 900 });
    expect(tokens).toEqual(['novo', 'novo']);
    expect(sessao.tokenAtual()).toBe('novo');
  });

  it('restaurar sem cookie válido fica deslogado, sem erro', async () => {
    const promessa = sessao.restaurar();
    http.expectOne('/api/v1/auth/refresh').flush({ detail: 'Sessão expirada' }, { status: 401, statusText: 'x' });
    await promessa;
    expect(sessao.autenticado()).toBe(false);
  });

  it('sair chama o logout (apaga o cookie), limpa a memória e vai para /entrar', async () => {
    await logar();
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const promessa = sessao.sair();
    http.expectOne('/api/v1/auth/logout').flush({});
    await promessa;
    expect(sessao.autenticado()).toBe(false);
    expect(sessao.tokenAtual()).toBeNull();
    expect(navegar).toHaveBeenCalledWith('/entrar');
  });
});
