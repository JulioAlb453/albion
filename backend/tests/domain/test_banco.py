from datetime import UTC, datetime

import pytest

from src.banco.domain.entities.movimiento_banco import MovimientoBanco, separar_repetidos
from src.core.domain.errors import ErrorDominio


def mov(minuto: int = 0, monto: int = 100_000, miembro: str = "Ana", segundo: int = 0) -> MovimientoBanco:
    return MovimientoBanco(datetime(2026, 11, 29, 21, minuto, segundo, tzinfo=UTC), miembro, monto)


class TestMovimientoBanco:
    def test_deposito_y_retiro_por_el_signo(self):
        assert mov(monto=5).es_deposito and not mov(monto=-5).es_deposito

    def test_limpia_el_nombre(self):
        assert mov(miembro="  Ana ").miembro == "Ana"

    @pytest.mark.parametrize("cambios", [dict(monto=0), dict(miembro="  ")])
    def test_datos_invalidos(self, cambios):
        with pytest.raises(ErrorDominio):
            mov(**cambios)

    def test_la_clave_ignora_los_segundos(self):
        # el juego muestra la hora al minuto: lo guardado con segundos sigue siendo el mismo
        assert mov(segundo=40).clave == mov().clave


class TestSepararRepetidos:
    def test_marca_los_que_ya_estaban(self):
        nuevos = [mov(1), mov(2, -50_000)]
        assert separar_repetidos(nuevos, [mov(2, -50_000).clave]) == [False, True]

    def test_mismo_monto_con_otro_signo_no_es_repetido(self):
        assert separar_repetidos([mov(1, -100_000)], [mov(1, 100_000).clave]) == [False]

    def test_dos_iguales_en_el_mismo_minuto_cuentan_por_separado(self):
        # el registro puede tener dos movimientos idénticos: si solo uno estaba, el otro es nuevo
        assert separar_repetidos([mov(1), mov(1)], [mov(1).clave]) == [True, False]
