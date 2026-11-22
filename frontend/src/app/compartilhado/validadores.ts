import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const digitos = (valor: unknown): string => String(valor ?? '').replace(/\D/g, '');

/** Validação rápida na tela (a API valida de novo, inclusive os dígitos verificadores). */
export function quantidadeDeDigitos(...permitidos: number[]): ValidatorFn {
  return (controle: AbstractControl): ValidationErrors | null => {
    if (!controle.value) return null;
    return permitidos.includes(digitos(controle.value).length) ? null : { digitos: true };
  };
}

export function cpfValido(controle: AbstractControl): ValidationErrors | null {
  const cpf = digitos(controle.value);
  if (!cpf) return null;
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return { cpf: true };
  for (const tamanho of [9, 10]) {
    const soma = [...cpf.slice(0, tamanho)].reduce((s, d, i) => s + Number(d) * (tamanho + 1 - i), 0);
    const verificador = ((soma * 10) % 11) % 10;
    if (verificador !== Number(cpf[tamanho])) return { cpf: true };
  }
  return null;
}

/** Para o grupo: o campo `confirmacao` precisa ser igual a `senha`. */
export function senhasIguais(grupo: AbstractControl): ValidationErrors | null {
  const senha = grupo.get('senha')?.value;
  const confirmacao = grupo.get('confirmacao')?.value;
  return confirmacao && senha !== confirmacao ? { senhasDiferentes: true } : null;
}
