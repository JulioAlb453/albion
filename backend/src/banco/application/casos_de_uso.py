from dataclasses import dataclass, replace
from datetime import timedelta

from src.banco.domain.entities.movimiento_banco import MovimientoBanco, separar_repetidos
from src.banco.domain.ports.i_registro_banco import IRegistroBanco
from src.core.application.fechas import a_utc
from src.usuarios.domain.entities.usuario import Usuario
from src.usuarios.domain.services.autorizacion import exigir_admin


@dataclass(frozen=True)
class ResultadoBanco:
    registrados: int
    repetidos: int


def _en_utc(movimientos: list[MovimientoBanco]) -> list[MovimientoBanco]:
    return [replace(m, fecha=a_utc(m.fecha)) for m in movimientos]


async def _repetidos(registro: IRegistroBanco, movimientos: list[MovimientoBanco]) -> list[bool]:
    if not movimientos:
        return []
    desde = min(m.fecha for m in movimientos).replace(second=0, microsecond=0)
    hasta = max(m.fecha for m in movimientos).replace(second=0, microsecond=0) + timedelta(minutes=1)
    return separar_repetidos(movimientos, await registro.claves_entre(desde, hasta))


class RevisarMovimientosBanco:
    """Qué movimientos ya están registrados, sin guardar nada."""

    def __init__(self, registro: IRegistroBanco):
        self._registro = registro

    async def ejecutar(self, actor: Usuario, movimientos: list[MovimientoBanco]) -> list[bool]:
        exigir_admin(actor)
        return await _repetidos(self._registro, _en_utc(movimientos))


class ImportarMovimientosBanco:
    """Registra los movimientos nuevos y se salta los que ya estaban."""

    def __init__(self, registro: IRegistroBanco):
        self._registro = registro

    async def ejecutar(self, actor: Usuario, movimientos: list[MovimientoBanco]) -> ResultadoBanco:
        exigir_admin(actor)
        movimientos = _en_utc(movimientos)
        repetidos = await _repetidos(self._registro, movimientos)
        nuevos = [m for m, ya in zip(movimientos, repetidos) if not ya]
        await self._registro.guardar(nuevos)
        return ResultadoBanco(len(nuevos), len(movimientos) - len(nuevos))
