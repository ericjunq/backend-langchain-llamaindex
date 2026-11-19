import { ApplicationConfig, LOCALE_ID, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { autenticacaoInterceptor } from './core/autenticacao.interceptor';
import { Sessao } from './core/sessao';
import { TituloDaPagina } from './titulo';

// Datas, números e moeda no padrão brasileiro (R$ 1.234,56 · 18/11/2026).
registerLocaleData(localePt);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withFetch(), withInterceptors([autenticacaoInterceptor])),
    // Antes da primeira tela: tenta recuperar a sessão pelo cookie httpOnly (sem ele, fica deslogado).
    provideAppInitializer(() => inject(Sessao).restaurar()),
    { provide: TitleStrategy, useClass: TituloDaPagina },
    { provide: LOCALE_ID, useValue: 'pt-BR' },
  ],
};
