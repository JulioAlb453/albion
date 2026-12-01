from src.usuarios.domain.entities.usuario import Rol


def mov(fecha="2026-11-29T21:31:00Z", miembro="Apaaricio", monto=-100_000):
    return {"fecha": fecha, "miembro": miembro, "monto": monto}


LOTE = [mov(), mov("2026-11-29T19:25:00Z", "Y023", 995_943)]


class TestBanco:
    async def test_importa_depositos_como_ingresos_y_retiros_como_gastos(self, entorno):
        admin = await entorno.encabezados()
        respuesta = await entorno.cliente.post("/api/banco/importar", json={"movimientos": LOTE}, headers=admin)
        assert respuesta.status_code == 200
        assert respuesta.json() == {"registrados": 2, "repetidos": 0}

        [ingreso] = (await entorno.cliente.get("/api/ingresos", headers=admin)).json()
        assert (ingreso["categoria"], ingreso["descripcion"], ingreso["monto"]) == (
            "otros", "Depósito de Y023 (banco del gremio)", 995_943,
        )
        assert ingreso["fecha"].startswith("2026-11-29T19:25:00")
        [gasto] = (await entorno.cliente.get("/api/gastos", headers=admin)).json()
        assert (gasto["categoria"], gasto["descripcion"], gasto["monto"]) == (
            "otros", "Retiro de Apaaricio (banco del gremio)", 100_000,
        )

    async def test_importar_dos_veces_no_duplica(self, entorno):
        admin = await entorno.encabezados()
        await entorno.cliente.post("/api/banco/importar", json={"movimientos": LOTE}, headers=admin)
        otra = [*LOTE, mov("2026-11-30T01:31:00Z", monto=-80_000)]
        respuesta = await entorno.cliente.post("/api/banco/importar", json={"movimientos": otra}, headers=admin)
        assert respuesta.json() == {"registrados": 1, "repetidos": 2}
        assert len((await entorno.cliente.get("/api/gastos", headers=admin)).json()) == 2

    async def test_reconoce_lo_registrado_a_mano_con_segundos(self, entorno):
        admin = await entorno.encabezados()
        manual = {"categoria": "donacion", "descripcion": "Y023", "monto": 995_943, "fecha": "2026-11-29T19:25:37Z"}
        await entorno.cliente.post("/api/ingresos", json=manual, headers=admin)
        respuesta = await entorno.cliente.post("/api/banco/revisar", json={"movimientos": LOTE}, headers=admin)
        assert respuesta.json() == {"repetidos": [False, True]}

    async def test_revisar_no_guarda_nada(self, entorno):
        admin = await entorno.encabezados()
        respuesta = await entorno.cliente.post("/api/banco/revisar", json={"movimientos": LOTE}, headers=admin)
        assert respuesta.json() == {"repetidos": [False, False]}
        assert (await entorno.cliente.get("/api/gastos", headers=admin)).json() == []

    async def test_solo_el_admin(self, entorno):
        general = await entorno.encabezados(Rol.GENERAL)
        for ruta in ("/api/banco/revisar", "/api/banco/importar"):
            assert (await entorno.cliente.post(ruta, json={"movimientos": LOTE}, headers=general)).status_code == 403

    async def test_rechaza_montos_en_cero(self, entorno):
        admin = await entorno.encabezados()
        respuesta = await entorno.cliente.post("/api/banco/importar", json={"movimientos": [mov(monto=0)]}, headers=admin)
        assert respuesta.status_code == 422
