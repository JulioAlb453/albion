from abc import ABC, abstractmethod
from datetime import datetime

from src.balance.domain.entities.ajuste_saldo import AjusteSaldo


class IAjusteSaldoRepository(ABC):
    @abstractmethod
    async def save(self, ajuste: AjusteSaldo) -> AjusteSaldo: ...

    @abstractmethod
    async def get_by_id(self, ajuste_id: int) -> AjusteSaldo | None: ...

    @abstractmethod
    async def list(self, desde: datetime | None = None) -> list[AjusteSaldo]: ...

    @abstractmethod
    async def delete(self, ajuste_id: int) -> None: ...
