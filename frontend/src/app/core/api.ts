/** Base da API. Relativa: em desenvolvimento o proxy do `ng serve` encaminha para o backend;
 *  em produção frontend e API ficam na mesma origem (o cookie de sessão é SameSite=Strict). */
export const API = '/api/v1';

export type Cargo = 'dono' | 'admin' | 'funcionario';

export interface Usuario {
  id: number;
  nome: string;
  cargo: Cargo | null;
  empresa_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface TokenResposta {
  access_token: string;
  token_type: string;
  /** Segundos até o access token vencer. */
  expires_in: number;
}
