from typing import Literal
from fastapi import APIRouter, BackgroundTasks, Depends, Query
from sqlalchemy.orm import Session
from security.dependencies import get_db
from security.security import get_current_user
from models.usuario_model import Usuarios
import services.previsao_service as service
import services.previsao_ml_service as ml
from previsao import motor

previsao_router = APIRouter(prefix='/previsoes', tags=['previsões'])

@previsao_router.get('/produtos/{id}')
def prever_produto(
    id: int,
    dias: int = Query(30, ge=1, le=180, description='Horizonte da previsão, em dias'),
    db: Session = Depends(get_db),
    usuario: Usuarios = Depends(get_current_user),
):
    return service.prever_produto(db, usuario, id, dias)

@previsao_router.get('/reposicao')
def sugerir_reposicao(
    prazo_entrega: int = Query(7, ge=0, le=90, description='Dias até o fornecedor entregar'),
    dias_cobertura: int = Query(30, ge=1, le=180, description='Por quantos dias a compra deve durar após chegar'),
    apenas_necessarios: bool = Query(True, description='Só produtos com compra sugerida > 0'),
    db: Session = Depends(get_db),
    usuario: Usuarios = Depends(get_current_user),
):
    return service.sugerir_reposicao(db, usuario, prazo_entrega, dias_cobertura, apenas_necessarios)


# --------------------------- Previsões com machine learning (calculadas de madrugada) ---------------------------
Horizonte = Literal['semana', 'mes', 'trimestre', 'semestre', 'ano']
HORIZONTE = Query('mes', description='Próximos 7 (semana), 30 (mes), 90 (trimestre), 180 (semestre) ou 365 dias (ano)')


@previsao_router.get('/estado')
def estado_previsoes(db: Session = Depends(get_db), usuario: Usuarios = Depends(get_current_user)):
    return ml.estado(db, usuario)


@previsao_router.post('/recalcular', status_code=202)
def recalcular_previsoes(tarefas: BackgroundTasks, db: Session = Depends(get_db),
                         usuario: Usuarios = Depends(get_current_user)):
    """Recalcula em segundo plano (responde na hora). Limite: uma vez a cada 10 minutos."""
    execucao_id = ml.iniciar_recalculo(db, usuario)
    tarefas.add_task(motor.executar, usuario.empresa_id, 'manual', execucao_id)
    return {'execucao_id': execucao_id, 'status': 'rodando'}


@previsao_router.get('/resumo')
def resumo_previsoes(horizonte: Horizonte = HORIZONTE, db: Session = Depends(get_db),
                     usuario: Usuarios = Depends(get_current_user)):
    return ml.resumo(db, usuario, horizonte)


@previsao_router.get('/produtos')
def previsoes_por_produto(horizonte: Horizonte = HORIZONTE, limite: int = Query(50, ge=1, le=200),
                          offset: int = Query(0, ge=0), db: Session = Depends(get_db),
                          usuario: Usuarios = Depends(get_current_user)):
    return ml.produtos(db, usuario, horizonte, limite, offset)


@previsao_router.get('/clientes')
def previsao_de_clientes(horizonte: Horizonte = HORIZONTE, db: Session = Depends(get_db),
                         usuario: Usuarios = Depends(get_current_user)):
    return ml.clientes(db, usuario, horizonte)
