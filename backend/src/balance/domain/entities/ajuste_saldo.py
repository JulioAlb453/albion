from dataclasses import dataclass
from datetime import datetime

from src.core.domain.errors import ErrorDominio


@dataclass
class AjusteSaldo:
    """Corrección manual: el saldo real del tesoro (visto en el juego) difiere del calculado.

    Guarda la diferencia, no el saldo: así los movimientos que se registren después, aunque
    sean de fechas anteriores, siguen sumándose sobre el saldo corregido.
    """

    saldo_real: int
    diferencia: int  # saldo_real - saldo calculado en el momento del ajuste
    fecha: datetime
    nota: str = ""
    id: int | None = None

    def __post_init__(self) -> None:
        self.nota = self.nota.strip()
        if self.saldo_real < 0:
            raise ErrorDominio("El saldo real no puede ser negativo")
        if self.diferencia == 0:
            raise ErrorDominio("El saldo real ya coincide con el calculado: no hay nada que ajustar")

    @property
    def saldo_calculado(self) -> int:
        return self.saldo_real - self.diferencia
