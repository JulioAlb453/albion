from datetime import datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from src.banco.domain.entities.movimiento_banco import MovimientoBanco
from src.bootstrap.contenedor import Contenedor
from src.core.infrastructure.http.dependencias import contenedor, usuario_actual
from src.usuarios.domain.entities.usuario import Usuario

router = APIRouter(prefix="/api/banco", tags=["banco"])


class MovimientoIn(BaseModel):
    fecha: datetime  # sin zona se toma como UTC, la hora del juego
    miembro: str = Field(min_length=1, max_length=60)
    monto: int  # positivo: depósito; negativo: retiro


class LoteIn(BaseModel):
    movimientos: list[MovimientoIn] = Field(max_length=500)

    def a_dominio(self) -> list[MovimientoBanco]:
        return [MovimientoBanco(m.fecha, m.miembro, m.monto) for m in self.movimientos]


class RevisionOut(BaseModel):
    repetidos: list[bool]


class ResultadoOut(BaseModel):
    registrados: int
    repetidos: int


@router.post("/revisar")
async def revisar(
    lote: LoteIn, usuario: Usuario = Depends(usuario_actual), c: Contenedor = Depends(contenedor)
) -> RevisionOut:
    """Qué movimientos del registro del banco ya están registrados, sin guardar nada."""
    return RevisionOut(repetidos=await c.revisar_banco.ejecutar(usuario, lote.a_dominio()))


@router.post("/importar")
async def importar(
    lote: LoteIn, usuario: Usuario = Depends(usuario_actual), c: Contenedor = Depends(contenedor)
) -> ResultadoOut:
    """Registra los depósitos como ingresos y los retiros como gastos; los repetidos se saltan."""
    resultado = await c.importar_banco.ejecutar(usuario, lote.a_dominio())
    return ResultadoOut(registrados=resultado.registrados, repetidos=resultado.repetidos)
