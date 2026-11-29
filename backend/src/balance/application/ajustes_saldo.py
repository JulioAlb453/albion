from src.balance.application.obtener_evolucion_balance_use_case import ObtenerEvolucionBalance
from src.balance.domain.entities.ajuste_saldo import AjusteSaldo
from src.balance.domain.ports.i_ajuste_saldo_repository import IAjusteSaldoRepository
from src.core.application.fechas import a_utc
from src.core.domain.errors import EntidadNoEncontrada
from src.core.domain.ports.i_reloj import IReloj
from src.usuarios.domain.entities.usuario import Usuario
from src.usuarios.domain.services.autorizacion import exigir_admin


class AjustarSaldo:
    """Pone el saldo en lo que de verdad hay en el tesoro: guarda la diferencia con lo calculado."""

    def __init__(self, ajustes: IAjusteSaldoRepository, evolucion: ObtenerEvolucionBalance, reloj: IReloj):
        self._ajustes = ajustes
        self._evolucion = evolucion
        self._reloj = reloj

    async def ejecutar(self, actor: Usuario, saldo_real: int, nota: str = "") -> AjusteSaldo:
        exigir_admin(actor)
        calculado = (await self._evolucion.ejecutar())[-1].saldo
        ajuste = AjusteSaldo(saldo_real, saldo_real - calculado, a_utc(self._reloj.ahora()), nota)
        return await self._ajustes.save(ajuste)


class ListarAjustes:
    def __init__(self, ajustes: IAjusteSaldoRepository):
        self._ajustes = ajustes

    async def ejecutar(self) -> list[AjusteSaldo]:
        return await self._ajustes.list()


class EliminarAjuste:
    def __init__(self, ajustes: IAjusteSaldoRepository):
        self._ajustes = ajustes

    async def ejecutar(self, actor: Usuario, ajuste_id: int) -> None:
        exigir_admin(actor)
        if await self._ajustes.get_by_id(ajuste_id) is None:
            raise EntidadNoEncontrada(f"No existe el ajuste {ajuste_id}")
        await self._ajustes.delete(ajuste_id)
