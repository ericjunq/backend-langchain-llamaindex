import { HttpErrorResponse } from '@angular/common/http';

/** Converte erros da API em uma frase para o usuário (as mensagens da API já vêm em português). */
export function mensagemDeErro(erro: unknown, padrao = 'Não foi possível concluir. Tente novamente.'): string {
  if (!(erro instanceof HttpErrorResponse)) return padrao;
  if (erro.status === 0) return 'Sem conexão com o servidor. Verifique sua internet e tente de novo.';
  if (erro.status === 429) return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
  const detalhe: unknown = erro.error?.detail;
  // 503 = serviço temporariamente fora (ex.: assistente): a API explica o motivo.
  if (erro.status === 503 && typeof detalhe === 'string') return detalhe;
  if (erro.status >= 500) return 'O servidor teve um problema. Tente novamente em instantes.';

  if (typeof detalhe === 'string') return detalhe;
  // 422 (validação): lista de erros do Pydantic; os nossos validadores já falam português.
  if (Array.isArray(detalhe) && typeof detalhe[0]?.msg === 'string') {
    return detalhe[0].msg.replace(/^Value error, /, '');
  }
  return padrao;
}
