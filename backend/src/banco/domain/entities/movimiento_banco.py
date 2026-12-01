from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime

from src.core.domain.errors import ErrorDominio

Clave = tuple[datetime, int]


@dataclass(frozen=True)
class MovimientoBanco:
    """Una fila del registro del tesoro del gremio: positivo es depósito, negativo es retiro."""

    fecha: datetime
    miembro: str
    monto: int

    def __post_init__(self) -> None:
        object.__setattr__(self, "miembro", self.miembro.strip())
        if self.monto == 0:
            raise ErrorDominio("El monto del movimiento no puede ser cero")
        if not self.miembro:
            raise ErrorDominio("El movimiento necesita el nombre del miembro")

    @property
    def es_deposito(self) -> bool:
        return self.monto > 0

    @property
    def clave(self) -> Clave:
        return clave(self.fecha, self.monto)


def clave(fecha: datetime, monto: int) -> Clave:
    """El juego muestra la hora al minuto: dos registros del mismo minuto y monto son el mismo."""
    return fecha.replace(second=0, microsecond=0), monto


def separar_repetidos(movimientos: list[MovimientoBanco], existentes: Iterable[Clave]) -> list[bool]:
    """Qué movimientos ya están registrados. Se cuenta cada clave: si el registro tiene dos
    movimientos idénticos y solo uno estaba, el otro es nuevo."""
    disponibles = Counter(existentes)
    repetidos = []
    for m in movimientos:
        ya = disponibles[m.clave] > 0
        if ya:
            disponibles[m.clave] -= 1
        repetidos.append(ya)
    return repetidos
