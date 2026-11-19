import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup } from '@angular/forms';
import { cpfValido, quantidadeDeDigitos, senhasIguais } from './validadores';
import { mensagemDeErro } from '../core/erros';

describe('validadores', () => {
  it('CPF: aceita com ou sem máscara e confere os dígitos verificadores', () => {
    expect(cpfValido(new FormControl('529.982.247-25'))).toBeNull();
    expect(cpfValido(new FormControl('52998224725'))).toBeNull();
    expect(cpfValido(new FormControl('529.982.247-24'))).toEqual({ cpf: true });
    expect(cpfValido(new FormControl('111.111.111-11'))).toEqual({ cpf: true });
  });

  it('telefone: 10 ou 11 dígitos, com ou sem máscara', () => {
    const tel = quantidadeDeDigitos(10, 11);
    expect(tel(new FormControl('(11) 91234-5678'))).toBeNull();
    expect(tel(new FormControl('1133334444'))).toBeNull();
    expect(tel(new FormControl('123'))).toEqual({ digitos: true });
  });

  it('senhas iguais', () => {
    const grupo = (a: string, b: string) => new FormGroup({ senha: new FormControl(a), confirmacao: new FormControl(b) });
    expect(senhasIguais(grupo('abc12345', 'abc12345'))).toBeNull();
    expect(senhasIguais(grupo('abc12345', 'outra'))).toEqual({ senhasDiferentes: true });
  });
});

describe('mensagemDeErro', () => {
  const erro = (status: number, error: unknown = null) => new HttpErrorResponse({ status, error });

  it('usa o detail da API e traduz casos comuns', () => {
    expect(mensagemDeErro(erro(409, { detail: 'Email, CPF ou telefone já cadastrado' }))).toBe('Email, CPF ou telefone já cadastrado');
    expect(mensagemDeErro(erro(422, { detail: [{ msg: 'Value error, CPF inválido' }] }))).toBe('CPF inválido');
    expect(mensagemDeErro(erro(429))).toContain('Muitas tentativas');
    expect(mensagemDeErro(erro(0))).toContain('Sem conexão');
    expect(mensagemDeErro(erro(500))).toContain('servidor');
  });
});
