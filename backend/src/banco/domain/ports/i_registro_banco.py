from abc import ABC, abstractmethod
from datetime import datetime

from src.banco.domain.entities.movimiento_banco import Clave, MovimientoBanco


class IRegistroBanco(ABC):
    """Dónde terminan los movimientos del banco: los depósitos como ingresos y los retiros como gastos."""

    @abstractmethod
    async def claves_entre(self, desde: datetime, hasta: datetime) -> list[Clave]:
        """Las claves (minuto, monto con signo) de los ingresos y gastos registrados en [desde, hasta)."""

    @abstractmethod
    async def guardar(self, movimientos: list[MovimientoBanco]) -> None:
        """Todo o nada."""
