from src.usuarios.domain.entities.usuario import Rol

# El reloj de pruebas marca 2026-11-25 12:00 UTC.
INICIAL = {"monto": 120_000_000, "fecha": "2026-11-25"}


async def preparar(entorno):
    """Saldo inicial de 120 M y un gasto de 500 k: el saldo calculado queda en 119.5 M."""
    admin = await entorno.encabezados()
    await entorno.cliente.put("/api/balance/saldo-inicial", json=INICIAL, headers=admin)
    await entorno.cliente.post("/api/gastos", json={"categoria": "reparaciones", "monto": 500_000}, headers=admin)
    return admin


async def ultimo_saldo(entorno, encabezados):
    return (await entorno.cliente.get("/api/balance/evolucion", headers=encabezados)).json()[-1]


class TestAjustesSaldo:
    async def test_el_admin_pone_el_saldo_real_y_se_guarda_la_diferencia(self, entorno):
        admin = await preparar(entorno)
        respuesta = await entorno.cliente.post(
            "/api/balance/ajustes", json={"saldo_real": 121_000_000, "nota": "depósitos sin registrar"}, headers=admin
        )
        assert respuesta.status_code == 201
        assert respuesta.json() | {"fecha": None} == {
            "id": 1, "saldo_real": 121_000_000, "saldo_calculado": 119_500_000, "diferencia": 1_500_000,
            "nota": "depósitos sin registrar", "fecha": None,
        }
        assert await ultimo_saldo(entorno, admin) == {
            "fecha": "2026-11-25", "ingresos": 0, "gastos": 500_000, "ajustes": 1_500_000, "saldo": 121_000_000,
        }

    async def test_un_segundo_ajuste_parte_del_saldo_ya_ajustado(self, entorno):
        admin = await preparar(entorno)
        await entorno.cliente.post("/api/balance/ajustes", json={"saldo_real": 121_000_000}, headers=admin)
        segundo = await entorno.cliente.post("/api/balance/ajustes", json={"saldo_real": 120_900_000}, headers=admin)
        assert (segundo.json()["saldo_calculado"], segundo.json()["diferencia"]) == (121_000_000, -100_000)
        assert (await ultimo_saldo(entorno, admin))["saldo"] == 120_900_000

    async def test_todos_listan_y_borrar_un_ajuste_lo_deshace(self, entorno):
        admin = await preparar(entorno)
        creado = (await entorno.cliente.post("/api/balance/ajustes", json={"saldo_real": 121_000_000}, headers=admin)).json()
        general = await entorno.encabezados(Rol.GENERAL)
        assert [a["id"] for a in (await entorno.cliente.get("/api/balance/ajustes", headers=general)).json()] == [creado["id"]]
        assert (await entorno.cliente.delete(f"/api/balance/ajustes/{creado['id']}", headers=general)).status_code == 403
        assert (await entorno.cliente.delete(f"/api/balance/ajustes/{creado['id']}", headers=admin)).status_code == 204
        assert (await ultimo_saldo(entorno, admin))["saldo"] == 119_500_000
        assert (await entorno.cliente.delete(f"/api/balance/ajustes/{creado['id']}", headers=admin)).status_code == 404

    async def test_permisos_y_errores(self, entorno):
        admin = await entorno.encabezados()
        sin_inicial = await entorno.cliente.post("/api/balance/ajustes", json={"saldo_real": 1}, headers=admin)
        assert sin_inicial.status_code == 404
        await preparar(entorno)
        general = await entorno.encabezados(Rol.GENERAL)
        assert (await entorno.cliente.post("/api/balance/ajustes", json={"saldo_real": 1}, headers=general)).status_code == 403
        assert (await entorno.cliente.post("/api/balance/ajustes", json={"saldo_real": -1}, headers=admin)).status_code == 422
        igual = await entorno.cliente.post("/api/balance/ajustes", json={"saldo_real": 119_500_000}, headers=admin)
        assert igual.status_code == 422
        assert "coincide" in igual.json()["detail"]
