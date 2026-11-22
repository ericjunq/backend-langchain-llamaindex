import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, CanActivateFn, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { destinoSeguro, exigeCargo, exigeEmpresa, exigeLogin, semEmpresa, soVisitante } from './guardas';
import { Sessao } from './sessao';
import { provedoresHttp, usuarioDeTeste } from '../../testes/apoio';

describe('guardas', () => {
  const rota = {} as ActivatedRouteSnapshot;
  const rodar = (guarda: CanActivateFn, url = '/painel') =>
    TestBed.runInInjectionContext(() => guarda(rota, { url } as RouterStateSnapshot));
  const comoUrl = (r: unknown) => (r instanceof UrlTree ? TestBed.inject(Router).serializeUrl(r) : r);
  const logado = (extra = {}) => TestBed.inject(Sessao).usuario.set(usuarioDeTeste(extra));

  beforeEach(() => TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([])] }));

  it('deslogado vai para /entrar levando só o caminho de volta', () => {
    expect(comoUrl(rodar(exigeLogin, '/vendas'))).toBe('/entrar?voltar=%2Fvendas');
  });

  it('sem empresa vai para /bem-vindo; com empresa não entra no /bem-vindo', () => {
    logado({ empresa_id: null, cargo: null });
    expect(comoUrl(rodar(exigeEmpresa))).toBe('/bem-vindo');
    expect(rodar(semEmpresa)).toBe(true);
    logado();
    expect(comoUrl(rodar(semEmpresa))).toBe('/painel');
  });

  it('quem já está logado não vê /entrar', () => {
    expect(rodar(soVisitante)).toBe(true);
    logado();
    expect(comoUrl(rodar(soVisitante))).toBe('/painel');
  });

  it('cargo sem permissão volta ao painel', () => {
    logado({ cargo: 'funcionario' });
    expect(comoUrl(rodar(exigeCargo('dono', 'admin')))).toBe('/painel');
    expect(rodar(exigeCargo('funcionario'))).toBe(true);
  });

  it('destinoSeguro aceita só caminhos internos (sem open redirect)', () => {
    expect(destinoSeguro('/vendas?x=1')).toBe('/vendas?x=1');
    expect(destinoSeguro('//site-malicioso.com')).toBeNull();
    expect(destinoSeguro('https://site-malicioso.com')).toBeNull();
    expect(destinoSeguro(undefined)).toBeNull();
  });
});
