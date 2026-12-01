from datetime import datetime

from src.banco.domain.entities.movimiento_banco import Clave, MovimientoBanco, clave
from src.banco.domain.ports.i_registro_banco import IRegistroBanco
from src.core.infrastructure.database import Database
from src.core.infrastructure.fechas_sql import a_texto, desde_texto
from src.gastos.domain.entities.gasto import CategoriaGasto
from src.ingresos.domain.entities.ingreso import CategoriaIngreso


class SqliteRegistroBanco(IRegistroBanco):
    """Escribe en las tablas de ingresos y gastos, en una sola transacción."""

    def __init__(self, db: Database):
        self._db = db

    async def claves_entre(self, desde: datetime, hasta: datetime) -> list[Clave]:
        rango = (a_texto(desde), a_texto(hasta))
        async with self._db.sesion() as conn:
            cursor = await conn.execute("SELECT fecha, monto FROM ingresos WHERE fecha >= ? AND fecha < ?", rango)
            ingresos = await cursor.fetchall()
            cursor = await conn.execute("SELECT fecha, monto FROM gastos WHERE fecha >= ? AND fecha < ?", rango)
            gastos = await cursor.fetchall()
        return [clave(desde_texto(f), m) for f, m in ingresos] + [clave(desde_texto(f), -m) for f, m in gastos]

    async def guardar(self, movimientos: list[MovimientoBanco]) -> None:
        async with self._db.sesion() as conn:
            for m in movimientos:
                if m.es_deposito:
                    tabla, categoria, texto = "ingresos", CategoriaIngreso.OTROS.value, f"Depósito de {m.miembro}"
                else:
                    tabla, categoria, texto = "gastos", CategoriaGasto.OTROS.value, f"Retiro de {m.miembro}"
                await conn.execute(
                    f"INSERT INTO {tabla} (categoria, descripcion, monto, fecha) VALUES (?, ?, ?, ?)",
                    (categoria, f"{texto} (banco del gremio)", abs(m.monto), a_texto(m.fecha)),
                )
