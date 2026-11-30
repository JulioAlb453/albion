import re
from dataclasses import dataclass

from src.core.domain.errors import ErrorDominio
from src.core.domain.value_objects.calidad import Calidad

# La mayoría lleva el tier en el id (T6_MAIN_SWORD); algunos no: bienes de lujo
# (TREASURE_*), energía avaloniana (QUESTITEM_TOKEN_AVALON), monturas únicas (UNIQUE_MOUNT_*).
_API_ID = re.compile(r"^([A-Z][A-Z0-9_]*?)(?:@(\d))?$")
_CON_TIER = re.compile(r"^T(\d)_")


@dataclass(frozen=True)
class ObjetoRef:
    """Identifica un objeto concreto del mercado: tipo, encantamiento y calidad.

    `base_id` es el identificador de Albion sin encantamiento, p. ej. `T6_MAIN_SWORD`.
    """

    base_id: str
    encantamiento: int = 0
    calidad: Calidad = Calidad.NORMAL

    def __post_init__(self) -> None:
        coincidencia = _API_ID.match(self.base_id)
        if coincidencia is None or coincidencia.group(2) is not None:
            raise ErrorDominio(f"Identificador de objeto inválido: {self.base_id!r}")
        if self.tier is not None and not 1 <= self.tier <= 8:
            raise ErrorDominio(f"Tier fuera de rango: {self.tier}")
        if not 0 <= self.encantamiento <= 4:
            raise ErrorDominio(f"Encantamiento fuera de rango: {self.encantamiento}")

    @property
    def tier(self) -> int | None:
        """El tier escrito en el id; None si el objeto no lo lleva (TREASURE_*, UNIQUE_MOUNT_*…)."""
        con_tier = _CON_TIER.match(self.base_id)
        return int(con_tier.group(1)) if con_tier else None

    @property
    def api_id(self) -> str:
        """Identificador que espera la API: `T6_MAIN_SWORD@2`."""
        return f"{self.base_id}@{self.encantamiento}" if self.encantamiento else self.base_id

    @property
    def etiqueta(self) -> str:
        """Notación de jugador: `T6.2`; vacía si el id no lleva tier."""
        return "" if self.tier is None else f"T{self.tier}.{self.encantamiento}"

    @classmethod
    def desde_api_id(cls, item_id: str, calidad: Calidad = Calidad.NORMAL) -> "ObjetoRef":
        coincidencia = _API_ID.match(item_id)
        if coincidencia is None:
            raise ErrorDominio(f"Identificador de objeto inválido: {item_id!r}")
        encantamiento = int(coincidencia.group(2) or 0)
        return cls(coincidencia.group(1), encantamiento, calidad)
