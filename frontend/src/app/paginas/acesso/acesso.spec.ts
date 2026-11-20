import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { ConvitePendente } from '../../core/convite-pendente';
import { Sessao } from '../../core/sessao';
import { provedoresHttp, ticks, usuarioDeTeste } from '../../../testes/apoio';
import { BemVindo } from './bem-vindo';
import { Cadastro } from './cadastro';
import { Entrar } from './entrar';

function preencher(html: HTMLElement, id: string, valor: string): void {
  const campo = html.querySelector<HTMLInputElement>(`#${id}`)!;
  campo.value = valor;
  campo.dispatchEvent(new Event('input'));
}

async function enviar(fixture: ComponentFixture<unknown>, seletor = 'form'): Promise<void> {
  (fixture.nativeElement as HTMLElement).querySelector(seletor)!.dispatchEvent(new Event('submit'));
  await fixture.whenStable();
}

describe('telas de acesso', () => {
  let http: HttpTestingController;
  let navegar: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...provedoresHttp, provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });
  afterEach(() => http.verify());

  describe('Entrar', () => {
    it('não chama a API com o formulário inválido', async () => {
      const fixture = TestBed.createComponent(Entrar);
      await fixture.whenStable();
      await enviar(fixture);
      const html = fixture.nativeElement as HTMLElement;
      expect(html.textContent).toContain('Informe um email válido.');
      http.expectNone('/api/v1/auth/login');
    });

    it('entra e volta para a página pedida antes do login', async () => {
      const fixture = TestBed.createComponent(Entrar);
      fixture.componentRef.setInput('voltar', '/vendas');
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      preencher(html, 'email', 'ana@teste.com');
      preencher(html, 'senha', 'senha1234');
      await enviar(fixture);

      http.expectOne('/api/v1/auth/login').flush({ access_token: 't', token_type: 'bearer', expires_in: 900 });
      await ticks();
      http.expectOne('/api/v1/usuarios/me').flush(usuarioDeTeste());
      await ticks(10);
      expect(navegar).toHaveBeenCalledWith('/vendas');
    });

    it('mostra a mensagem da API quando as credenciais estão erradas', async () => {
      const fixture = TestBed.createComponent(Entrar);
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      preencher(html, 'email', 'ana@teste.com');
      preencher(html, 'senha', 'errada123');
      await enviar(fixture);
      http.expectOne('/api/v1/auth/login').flush({ detail: 'Credenciais inválidas' }, { status: 401, statusText: 'x' });
      await ticks(10);
      await fixture.whenStable();
      expect(html.querySelector('[role="alert"]')?.textContent).toContain('Credenciais inválidas');
      expect(html.querySelector<HTMLInputElement>('#senha')!.value).toBe(''); // senha apagada
    });

    it('avisa quando a sessão expirou', async () => {
      const fixture = TestBed.createComponent(Entrar);
      fixture.componentRef.setInput('sessao', 'expirada');
      await fixture.whenStable();
      expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sua sessão expirou');
    });
  });

  describe('Cadastro', () => {
    async function montarPreenchido(confirmacao = 'senha1234') {
      const fixture = TestBed.createComponent(Cadastro);
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      const dados: Record<string, string> = {
        nome: 'Ana', sobrenome: 'Silva', email: 'ana@teste.com', cpf: '529.982.247-25',
        telefone: '(11) 91234-5678', senha: 'senha1234', confirmacao,
      };
      for (const [id, valor] of Object.entries(dados)) preencher(html, id, valor);
      return { fixture, html };
    }

    it('confere a confirmação de senha antes de enviar', async () => {
      const { fixture, html } = await montarPreenchido('outra-senha');
      await enviar(fixture);
      expect(html.textContent).toContain('As senhas não conferem.');
      http.expectNone('/api/v1/usuarios');
    });

    it('cria a conta (sem mandar a confirmação), entra e vai para /bem-vindo', async () => {
      const { fixture } = await montarPreenchido();
      await enviar(fixture);
      const cadastro = http.expectOne('/api/v1/usuarios');
      expect(cadastro.request.body).toEqual({
        nome: 'Ana', sobrenome: 'Silva', email: 'ana@teste.com', cpf: '529.982.247-25',
        telefone: '(11) 91234-5678', senha: 'senha1234',
      });
      cadastro.flush({ id: 1 }, { status: 201, statusText: 'Created' });
      await ticks();
      http.expectOne('/api/v1/auth/login').flush({ access_token: 't', token_type: 'bearer', expires_in: 900 });
      await ticks();
      http.expectOne('/api/v1/usuarios/me').flush(usuarioDeTeste({ empresa_id: null, cargo: null }));
      await ticks(10);
      expect(navegar).toHaveBeenCalledWith('/bem-vindo');
    });

    it('mostra o conflito vindo da API', async () => {
      const { fixture, html } = await montarPreenchido();
      await enviar(fixture);
      http.expectOne('/api/v1/usuarios').flush({ detail: 'Email, CPF ou telefone já cadastrado' }, { status: 409, statusText: 'x' });
      await ticks(10);
      await fixture.whenStable();
      expect(html.querySelector('[role="alert"]')?.textContent).toContain('já cadastrado');
    });
  });

  describe('BemVindo', () => {
    beforeEach(() => TestBed.inject(Sessao).usuario.set(usuarioDeTeste({ empresa_id: null, cargo: null })));

    it('cria a empresa, recarrega o usuário (agora dono) e vai ao painel', async () => {
      const fixture = TestBed.createComponent(BemVindo);
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      expect(html.querySelector('h1')?.textContent).toContain('Olá, Ana!');
      preencher(html, 'nome-empresa', 'Loja da Ana');
      preencher(html, 'cnpj', '11.222.333/0001-81');
      preencher(html, 'email-empresa', 'loja@teste.com');
      preencher(html, 'telefone-empresa', '1133334444');
      await enviar(fixture, 'form[aria-labelledby="titulo-empresa"]');

      http.expectOne('/api/v1/empresa').flush({ id: 10 }, { status: 201, statusText: 'Created' });
      await ticks();
      http.expectOne('/api/v1/usuarios/me').flush(usuarioDeTeste());
      await ticks(10);
      expect(TestBed.inject(Sessao).temEmpresa()).toBe(true);
      expect(navegar).toHaveBeenCalledWith('/painel');
    });

    it('vindo do link de convite, o código já aparece preenchido', async () => {
      TestBed.inject(ConvitePendente).codigo.set('xyz-789');
      const fixture = TestBed.createComponent(BemVindo);
      await fixture.whenStable();
      expect((fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#codigo')!.value).toBe('xyz-789');
    });

    it('aceita o convite enviando o código no corpo (nunca na URL)', async () => {
      const fixture = TestBed.createComponent(BemVindo);
      await fixture.whenStable();
      const html = fixture.nativeElement as HTMLElement;
      preencher(html, 'codigo', '  abc-123  ');
      await enviar(fixture, 'form[aria-labelledby="titulo-convite"]');
      const req = http.expectOne('/api/v1/convites/aceitar');
      expect(req.request.body).toEqual({ token: 'abc-123' });
      req.flush({ detail: 'Convite expirado' }, { status: 410, statusText: 'x' });
      await ticks(10);
      await fixture.whenStable();
      expect(html.querySelector('[role="alert"]')?.textContent).toContain('Convite expirado');
    });
  });
});
