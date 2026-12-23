// Panel del superadministrador. Solo se descarga cuando Supabase confirma que eres tú.
(() => {
  const { supabase } = window.ipucCtx;
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  document.body.insertAdjacentHTML("beforeend", `<style>
  #aBtn{position:fixed;left:14px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:900;padding:12px 18px;border:0;border-radius:24px;background:#b4542b;color:#fff;font-weight:700}
  #aPan{position:fixed;inset:0;z-index:960;background:#0b1020;color:#e9ecf6;overflow:auto;padding:calc(12px + env(safe-area-inset-top)) 12px 40px;display:none}
  #aPan button,#aPan input{font:inherit;font-size:15px;padding:9px;border-radius:10px;border:1px solid #ffffff22;background:#121a33;color:#e9ecf6}
  #aPan .f{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}#aPan .m{border-bottom:1px solid #ffffff18;padding:10px 0}
  </style><button id="aBtn">Administrar</button>
  <div id="aPan"><div class="f"><button data-v="cuentas">Cuentas</button><button data-v="papelera">Papelera</button>
  <button data-v="historial">Historial</button><button data-v="ajustes">Ajustes</button><button id="aX">Cerrar</button></div>
  <p id="aInfo"></p><div id="aList"></div></div>`);
  const $ = (id) => document.getElementById(id);
  let vista = "cuentas";

  async function rpc(accion, p = {}) {
    const { data, error } = await supabase.rpc("admin", { p_accion: accion, p });
    if (error) throw new Error(error.message);
    return data;
  }
  const boton = (a, texto, extra = "") => `<button data-a="${a}" ${extra}>${texto}</button>`;
  const si = (v) => v ? "Sí" : "No";

  async function pintar() {
    $("aInfo").textContent = "Cargando…";
    let html = "";
    if (vista === "cuentas") {
      html = `<div class="f"><input id="aCorreo" type="email" placeholder="correo@ejemplo.com">${boton("nuevo", "Autorizar correo")}</div>` +
        (await rpc("cuentas")).map((c) => `<div class="m"><b>${esc(c.nombre || c.correo)}</b><br><small>${esc(c.correo)}
        · ${c.bloqueado ? "BLOQUEADO" : c.autorizado ? "autorizado" : "pendiente"}${c.temporal ? " · permiso temporal activo" : ""}</small>
        <div class="f" data-correo="${esc(c.correo)}">${c.autorizado
          ? boton("editar", "Editar: " + si(c.puede_editar)) + boton("eliminar", "Eliminar: " + si(c.puede_eliminar)) +
            boton("temporal", "Permiso 1 hora") + boton("bloquear", c.bloqueado ? "Desbloquear" : "Bloquear") + boton("quitar", "Quitar acceso")
          : boton("autorizar", "Autorizar")}</div></div>`).join("");
    } else if (vista === "papelera") {
      html = (await rpc("papelera")).map((m) => `<div class="m"><b>${esc(m.first_names)} ${esc(m.last_names)}</b><br>
        <small>${esc(m.identification)} · eliminó ${esc(m.deleted_por)} · ${new Date(m.deleted_at).toLocaleString("es-CO")}</small>
        <div class="f">${boton("restaurar", "Restaurar", `data-id="${esc(m.id)}"`)}</div></div>`).join("") || "La papelera está vacía.";
    } else if (vista === "historial") {
      html = (await rpc("historial")).map((h) => `<div class="m"><b>${esc(h.first_names)} ${esc(h.last_names)}</b><br>
        <small>Cambió ${esc(h.quien || "sistema")} · ${new Date(h.cuando).toLocaleString("es-CO")}</small>
        <div class="f">${boton("deshacer", "Volver a como estaba antes", `data-id="${h.id}"`)}</div></div>`).join("") || "Sin cambios todavía.";
    } else {
      const c = await rpc("config");
      html = `<p>Minutos que cada persona puede editar o eliminar lo que ella registró:</p>
        <div class="f"><input id="aMin" type="number" min="0" max="1440" value="${c.minutos}">${boton("minutos", "Guardar")}</div>
        <div class="f">${boton("exportar", "Descargar miembros (Excel/CSV)")}${boton("cerrar_enlaces", "Cerrar todos los enlaces vigentes")}</div>`;
    }
    $("aList").innerHTML = html;
    $("aInfo").textContent = "";
  }

  async function exportar() {
    let filas = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await supabase.from("members").select("*").order("created_at").order("id").range(i, i + 999);
      if (error) throw new Error(error.message);
      filas = filas.concat(data);
      if (data.length < 1000) break;
    }
    if (!filas.length) return;
    // El apóstrofo evita que Excel ejecute como fórmula lo escrito en el formulario público
    const celda = (v) => { let t = String(v ?? ""); if (/^[=+\-@]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
    const cols = Object.keys(filas[0]);
    const csv = "\ufeff" + [cols, ...filas.map((f) => cols.map((c) => f[c]))].map((f) => f.map(celda).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `miembros_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  $("aBtn").onclick = () => { $("aPan").style.display = "block"; pintar().catch(fallo); };
  $("aX").onclick = () => $("aPan").style.display = "none";
  const fallo = (e) => $("aInfo").textContent = "Error: " + e.message;

  $("aPan").onclick = async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.v) { vista = b.dataset.v; return pintar().catch(fallo); }
    const a = b.dataset.a; if (!a) return;
    if (["quitar", "bloquear", "deshacer", "cerrar_enlaces"].includes(a) && b.textContent !== "¿Seguro? Toca otra vez") {
      b.textContent = "¿Seguro? Toca otra vez"; return;
    }
    try {
      if (a === "exportar") return await exportar();
      if (a === "nuevo") await rpc("autorizar", { correo: $("aCorreo").value.trim() });
      else if (a === "minutos") await rpc(a, { valor: parseInt($("aMin").value, 10) || 0 });
      else await rpc(a, { correo: b.parentElement.dataset.correo, id: b.dataset.id });
      await pintar();
    } catch (err) { fallo(err); }
  };
})();
