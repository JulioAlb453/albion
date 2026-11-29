from datetime import datetime

from src.balance.domain.entities.ajuste_saldo import AjusteSaldo
from src.balance.domain.ports.i_ajuste_saldo_repository import IAjusteSaldoRepository
from src.core.infrastructure.database import Database
from src.core.infrastructure.fechas_sql import a_texto, a_texto_o_none, desde_texto
from src.core.infrastructure.sql import clausula_where

_COLUMNAS = "id, saldo_real, diferencia, fecha, nota"


def _a_ajuste(fila: tuple) -> AjusteSaldo:
    id_, saldo_real, diferencia, fecha, nota = fila
    return AjusteSaldo(saldo_real, diferencia, desde_texto(fecha), nota, id_)


class SqliteAjusteSaldoRepository(IAjusteSaldoRepository):
    def __init__(self, db: Database):
        self._db = db

    async def save(self, ajuste: AjusteSaldo) -> AjusteSaldo:
        async with self._db.sesion() as conn:
            cursor = await conn.execute(
                "INSERT INTO ajustes_saldo (saldo_real, diferencia, fecha, nota) VALUES (?, ?, ?, ?)",
                (ajuste.saldo_real, ajuste.diferencia, a_texto(ajuste.fecha), ajuste.nota),
            )
            ajuste.id = cursor.lastrowid
        return ajuste

    async def get_by_id(self, ajuste_id: int) -> AjusteSaldo | None:
        async with self._db.sesion() as conn:
            cursor = await conn.execute(f"SELECT {_COLUMNAS} FROM ajustes_saldo WHERE id = ?", (ajuste_id,))
            fila = await cursor.fetchone()
        return None if fila is None else _a_ajuste(fila)

    async def list(self, desde: datetime | None = None) -> list[AjusteSaldo]:
        donde, parametros = clausula_where([("fecha >= ?", a_texto_o_none(desde))])
        async with self._db.sesion() as conn:
            cursor = await conn.execute(f"SELECT {_COLUMNAS} FROM ajustes_saldo {donde} ORDER BY fecha, id", parametros)
            filas = await cursor.fetchall()
        return [_a_ajuste(fila) for fila in filas]

    async def delete(self, ajuste_id: int) -> None:
        async with self._db.sesion() as conn:
            await conn.execute("DELETE FROM ajustes_saldo WHERE id = ?", (ajuste_id,))
