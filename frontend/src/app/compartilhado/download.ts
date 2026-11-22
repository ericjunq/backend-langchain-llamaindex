import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

/**
 * Baixa um arquivo da API autenticada (o Bearer vai pelo interceptor) e entrega ao navegador.
 * O arquivo não fica guardado em lugar nenhum além da pasta de downloads de quem pediu.
 */
export async function baixarArquivo(
  http: HttpClient, documento: Document, url: string, params: Record<string, string> = {}, nomePadrao = 'arquivo.xlsx',
): Promise<string> {
  const resposta = await firstValueFrom(http.get(url, { params: new HttpParams({ fromObject: params }), responseType: 'blob', observe: 'response' }));
  const disposicao = resposta.headers.get('Content-Disposition') ?? '';
  const nome = /filename="?([^"]+)"?/.exec(disposicao)?.[1] ?? nomePadrao;

  const endereco = URL.createObjectURL(resposta.body!);
  const link = documento.createElement('a');
  link.href = endereco;
  link.download = nome;
  documento.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(endereco);
  return nome;
}
