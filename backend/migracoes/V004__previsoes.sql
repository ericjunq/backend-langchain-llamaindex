-- V004: previsões com machine learning (resultados prontos para leitura rápida).
-- previsoes: totais por horizonte (7/30/90/180/365 dias) e curva diária das séries da empresa,
--   com faixa provável (80%), modelo vencedor e erro do backtest. Recalculada inteira a cada execução.
-- previsoes_execucoes: histórico dos cálculos (agenda das 03:00 ou botão "recalcular").
-- LGPD: só números agregados; nenhum dado pessoal.

CREATE TABLE previsoes (
	id BIGSERIAL NOT NULL, 
	empresa_id INTEGER NOT NULL, 
	serie VARCHAR(20) NOT NULL, 
	produto_id INTEGER, 
	horizonte_dias INTEGER, 
	data DATE, 
	valor NUMERIC(14, 2) NOT NULL, 
	minimo NUMERIC(14, 2) NOT NULL, 
	maximo NUMERIC(14, 2) NOT NULL, 
	modelo VARCHAR(20) NOT NULL, 
	erro_pct NUMERIC(7, 2), 
	historico_dias INTEGER NOT NULL, 
	gerada_em TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(empresa_id) REFERENCES empresas (id), 
	FOREIGN KEY(produto_id) REFERENCES produtos (id)
);

CREATE INDEX ix_previsoes_empresa_serie ON previsoes (empresa_id, serie, horizonte_dias);

CREATE TABLE previsoes_execucoes (
	id SERIAL NOT NULL, 
	empresa_id INTEGER NOT NULL, 
	origem VARCHAR(10) NOT NULL, 
	status VARCHAR(10) NOT NULL, 
	iniciada_em TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL, 
	concluida_em TIMESTAMP WITH TIME ZONE, 
	detalhes JSON, 
	PRIMARY KEY (id), 
	FOREIGN KEY(empresa_id) REFERENCES empresas (id)
);

CREATE INDEX ix_previsoes_execucoes_empresa ON previsoes_execucoes (empresa_id, iniciada_em);
