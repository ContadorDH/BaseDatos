// Panel del superadministrador. Solo se descarga cuando Supabase confirma que eres tú.
(() => {
  const { supabase } = window.ipucCtx;
  const menu = document.querySelector("#kUser .card2");
  if (!menu || document.getElementById("aPan")) return;
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const $ = (id) => document.getElementById(id);

  document.head.insertAdjacentHTML("beforeend", `<style>
  #aPan{position:fixed;inset:0;z-index:960;display:none;overflow:auto;overscroll-behavior:contain;background:var(--bg);color:var(--text);padding:0 16px calc(32px + env(safe-area-inset-bottom))}
  #aPan>*{max-width:560px;margin-left:auto;margin-right:auto}
  #aPan header{position:sticky;top:0;display:flex;align-items:center;gap:12px;background:var(--bg);padding:calc(14px + env(safe-area-inset-top)) 0 12px}
  #aPan h2{margin:0;font-size:22px}
  #aPan button,#aPan input,#aSheet button{font:inherit;font-size:15px;color:var(--text)}
  #aPan .back{width:42px;height:42px;border-radius:50%;border:1px solid var(--border);background:var(--card);font-size:20px}
  #aPan .row{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:var(--card);border:1px solid var(--border);border-radius:18px;padding:14px;margin-bottom:10px}
  #aPan .row>span{flex:1;min-width:0;overflow-wrap:anywhere}#aPan .row b{display:block}#aPan small,#aPan p{color:var(--muted)}
  #aPan .av{flex:0 0 42px;height:42px;border-radius:50%;display:grid;place-items:center;background:var(--accent);color:#fff;font-weight:800}
  #aPan .chip{flex:0 0 auto;font-size:12px;padding:4px 10px;border-radius:20px;background:var(--soft,var(--border))}
  #aPan .sw{flex:0 0 46px;height:26px;border-radius:20px;background:var(--muted);position:relative}
  #aPan .sw:after{content:"";position:absolute;width:20px;height:20px;top:3px;left:3px;border-radius:50%;background:#fff;transition:.2s}
  #aPan .on{background:var(--accent)}#aPan .on:after{left:23px}
  #aPan input{width:100%;box-sizing:border-box;padding:13px;border-radius:14px;border:1px solid var(--border);background:var(--card);margin-bottom:10px}
  #aPan .main,#aSheet .main{width:100%;padding:13px;border:0;border-radius:14px;background:var(--accent);color:#fff;font-weight:700;margin-bottom:10px}
  #aPan .red{color:#ff4c6a}
  #aSheet{position:fixed;inset:0;z-index:970;display:none;align-items:flex-end;justify-content:center;background:#0008}
  #aSheet>div{width:100%;max-width:560px;background:var(--card);color:var(--text);border-radius:24px 24px 0 0;padding:20px 16px calc(20px + env(safe-area-inset-bottom))}
  #aSheet .no{width:100%;padding:13px;border-radius:14px;border:1px solid var(--border);background:transparent}
  </style>`);
  document.body.insertAdjacentHTML("beforeend", `<button id="aOpen" hidden></button>
  <div id="aPan"><header><button class="back" data-a="atras" aria-label="Atrás">←</button><h2 id="aTit"></h2></header>
  <p id="aInfo"></p><div id="aList"></div></div>
  <div id="aSheet"><div><p id="aPreg"></p><div id="aTiempos"></div><button class="main" id="aSi" data-a="si">Sí, continuar</button><button class="no" data-a="no">Cancelar</button></div></div>`);
  // Entrada dentro del menú del perfil, antes de "Cerrar sesión"
  const item = document.createElement("button");
  item.type = "button"; item.dataset.k = "aOpen"; item.textContent = "Superadministrador";
  const salir = menu.querySelector('[data-k="btnLogout"]');
  if (salir) { item.className = salir.className; salir.before(item); } else menu.appendChild(item);

  let pila = [], cuentas = [], despues = null, turno = 0;

  async function rpc(accion, p = {}) {
    const { data, error } = await supabase.rpc("admin", { p_accion: accion, p });
    if (error) throw new Error(error.message);
    return data;
  }
  const fila = (attrs, titulo, sub, fin = "›", antes = "") =>
    `<button class="row" ${attrs}>${antes}<span><b>${titulo}</b><small>${sub}</small></span>${fin}</button>`;
  const ir = (v, extra = {}) => fila(`data-ir="${v}"`, extra.t, extra.s);
  const estado = (c) => c.es_yo ? "Superadmin" : c.bloqueado ? "Bloqueado" : !c.autorizado ? "Pendiente" : "Activo";
  const fecha = (d) => new Date(d).toLocaleString("es-CO", { dateStyle: "medium", timeStyle: "short" });
  const TIT = { inicio: "Superadministrador", cuentas: "Cuentas", cuenta: "Permisos de la cuenta", papelera: "Papelera", historial: "Historial de cambios", ajustes: "Ajustes" };

  const opciones = { estado:"Estado del miembro", familia:"Familias", cartas:"Cartas y certificados", informe:"Informe para el pastor" };
  async function pintar() {
    const p = pila[pila.length - 1], mio = ++turno;
    $("aPan").style.display = p ? "block" : "none";
    $("aSheet").style.display = "none";
    if (!p) return;
    if (p.v === "conf" || p.v === "tiempo") {
      const t = p.v === "tiempo";
      $("aPreg").textContent = t && p.opcion ? "¿Por cuánto tiempo autorizas «" + opciones[p.opcion] + "»?" : t ? "¿Por cuánto tiempo podrá editar y eliminar?" : p.texto;
      $("aSi").style.display = t ? "none" : "";
      $("aTiempos").innerHTML = !t ? "" : [[15, "15 minutos"], [30, "30 minutos"], [60, "1 hora"], [180, "3 horas"], [1440, "1 día"]]
        .map(([m, n]) => `<button class="main" data-min="${m}">${n}</button>`).join("") +
        (p.activo ? `<button class="main" data-min="0" style="background:#d63a55">Quitar el permiso temporal</button>` : "");
      $("aSheet").style.display = "flex"; return;
    }
    $("aTit").textContent = TIT[p.v];
    $("aList").innerHTML = ""; $("aInfo").textContent = "Cargando…";
    let html = "";
    if (p.v === "inicio") {
      html = ir("cuentas", { t: "Cuentas", s: "Quién entra y qué puede hacer" }) +
        ir("papelera", { t: "Papelera", s: "Recuperar miembros eliminados" }) +
        ir("historial", { t: "Historial", s: "Ver y deshacer cambios" }) +
        ir("ajustes", { t: "Ajustes", s: "Tiempo de edición, respaldo y enlaces" }) +
        fila('data-gestion="uso"', "Almacenamiento", '<span id="aUso">Consultar uso y espacio disponible</span>') +
        fila('data-gestion="optimizar"', "Optimizar archivos", "Comprimir fotos y documentos");
    } else if (p.v === "cuentas" || p.v === "cuenta") {
      const yo = (await supabase.auth.getSession()).data.session?.user?.email?.toLowerCase();
      cuentas = (await rpc("cuentas")).map((c) => ({ ...c, es_yo: c.correo === yo }));
      if (p.v === "cuentas") {
        html = `<input id="aCorreo" type="email" placeholder="Autorizar un correo nuevo"><button class="main" data-a="nuevo">Autorizar correo</button>` +
          cuentas.map((c) => fila(`data-ir="cuenta" data-correo="${esc(c.correo)}"`, esc(c.nombre || c.correo), esc(c.correo),
            `<i class="chip">${estado(c)}</i>`, `<i class="av">${esc((c.nombre || c.correo)[0].toUpperCase())}</i>`)).join("");
      } else {
        const c = cuentas.find((x) => x.correo === p.correo);
        const hasta = c?.temporal ? (await supabase.rpc("admin_permiso", { p_correo: c.correo })).data : null;
        const permisos = c?.autorizado && !c.es_yo ? await supabase.rpc("kabod_permisos",{p_correo:c.correo}) : {};
        const accesos = permisos.data?.accesos || {};
        const sw = (a, t, s, on) => fila(`data-a="${a}"`, t, s, `<i class="sw ${on ? "on" : ""}"></i>`);
        html = !c ? "<p>Esta cuenta ya no tiene acceso.</p>" : `<p><b>${esc(c.nombre || "Sin nombre")}</b><br>${esc(c.correo)} · ${estado(c)}</p>` +
          (c.es_yo ? "<p>Es tu cuenta: tienes todos los permisos.</p>" : !c.autorizado ? `<button class="main" data-a="autorizar">Autorizar</button>` :
            sw("editar", "Editar cualquier registro", "Siempre, también los de otras personas", c.puede_editar) +
            sw("eliminar", "Eliminar cualquier registro", "Van a la papelera", c.puede_eliminar) +
            fila(`data-a="temporal"`, "Permiso temporal", c.temporal ? (hasta ? "Activo hasta " + fecha(hasta) : "Activo ahora") : "Elige por cuánto tiempo") +
            (permisos.error ? "<p>No se pudieron consultar los permisos de funciones.</p>" :
              Object.entries(opciones).map(([k,t]) => fila('data-opcion="'+k+'" data-activo="'+!!accesos[k]+'"',t,
                accesos[k] ? "Activo hasta " + fecha(accesos[k]) : "Autorizar por tiempo limitado")).join("")) +
            sw("bloquear", "Bloquear cuenta", "No puede ver ni hacer nada", c.bloqueado) +
            fila(`data-a="quitar"`, `<span class="red">Quitar acceso</span>`, "Vuelve a quedar sin autorización"));
      }
    } else if (p.v === "papelera") {
      html = (await rpc("papelera")).map((m) => fila(`data-a="restaurar" data-id="${esc(m.id)}"`, esc(`${m.first_names} ${m.last_names}`),
        `Eliminó ${esc(m.deleted_por)} · ${fecha(m.deleted_at)}`, `<i class="chip">Restaurar</i>`)).join("") || "<p>La papelera está vacía.</p>";
    } else if (p.v === "historial") {
      html = (await rpc("historial")).map((h) => fila(`data-a="deshacer" data-id="${h.id}"`, esc(`${h.first_names} ${h.last_names}`),
        `Cambió ${esc(h.quien || "sistema")} · ${fecha(h.cuando)}`, `<i class="chip">Deshacer</i>`)).join("") || "<p>Sin cambios todavía.</p>";
    } else {
      const c = await rpc("config");
      html = `<p>Minutos que cada persona puede editar o eliminar lo que ella misma registró</p>
        <input id="aMin" type="number" min="0" max="1440" value="${c.minutos}"><button class="main" data-a="minutos">Guardar tiempo</button>` +
        fila(`data-a="exportar"`, "Descargar respaldo", "Lista de miembros para Excel") +
        fila(`data-a="limpiar"`, "Borrar archivos sin uso", "Fotos y documentos que ya nadie usa") +
        fila(`data-a="cerrar_enlaces"`, `<span class="red">Cerrar enlaces compartidos</span>`, "Los enlaces enviados dejan de funcionar");
    }
    if (mio !== turno) return;
    $("aList").innerHTML = html; if (p.v === "inicio") window.kMedir?.(); $("aInfo").textContent = "";
  }
  const fallo = (e) => $("aInfo").textContent = "Error: " + e.message;
  const mostrar = () => pintar().catch(fallo);
  // Cada pantalla es un paso del historial: "atrás" cierra una a la vez
  function abrir(paso) { pila.push(paso); history.pushState({ adm: pila.length }, ""); mostrar(); }

  let ultimoAtras = 0;
  // La app principal es la única que escucha "atrás" y le pregunta primero al panel
  window.kAdminAtras = (e) => {
    ultimoAtras = Date.now();
    if (!pila.length) return false;
    pila.length = Math.min(pila.length, e.state?.adm || 0);
    const fn = despues; despues = null;
    fn ? fn() : mostrar();
    return true;
  };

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
    filas.forEach((f) => { f.age = window.ipucEdad(f.birth_date) ?? f.age; });
    const cols = Object.keys(filas[0]);
    const csv = "\ufeff" + [cols, ...filas.map((f) => cols.map((c) => f[c]))].map((f) => f.map(celda).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `miembros_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  async function limpiar() {
    const { data, error } = await supabase.rpc("archivos_sin_uso");
    if (error) throw new Error(error.message);
    if (!data.length) return void ($("aInfo").textContent = "No hay archivos sin uso.");
    const mb = (data.reduce((s, f) => s + f.bytes, 0) / 1048576).toFixed(1);
    abrir({ v: "conf", texto: `¿Borrar ${data.length} archivo(s) sin uso (${mb} MB)? No se puede deshacer.`, fn: async () => {
      for (const b of ["member-photos", "member-docs"]) {
        const rutas = data.filter((f) => f.bucket === b).map((f) => f.nombre);
        if (!rutas.length) continue;
        const r = await supabase.storage.from(b).remove(rutas);
        if (r.error) return fallo(r.error);
      }
      await pintar();
      $("aInfo").textContent = "Archivos borrados.";
    } });
  }

  $("aOpen").onclick = () => abrir({ v: "inicio" });

  async function ejecutar(a, datos) {
    try {
      await rpc(a, datos);
      await pintar();
      $("aInfo").textContent = "Listo.";
    } catch (e) { fallo(e); }
  }
  async function clic(e) {
    const b = e.target.closest("button"); if (!b) return;
    const a = b.dataset.a, p = pila[pila.length - 1];
    if (b.dataset.gestion) return window.kHerramienta?.(b.dataset.gestion);
    if (b.dataset.opcion) return abrir({v:"tiempo",opcion:b.dataset.opcion,activo:b.dataset.activo==="true"});
    if (b.dataset.ir) return abrir({ v: b.dataset.ir, correo: b.dataset.correo });
    if (a === "atras" || a === "no") return history.back();
    if (b.dataset.min !== undefined) {
      const correo = pila[pila.length - 2].correo, minutos = Number(b.dataset.min);
      despues = async () => {
        await mostrar();
        const { error } = p.opcion ?
          await supabase.rpc("kabod_permisos",{p_correo:correo,p_opcion:p.opcion,p_minutos:minutos}) :
          await supabase.rpc("admin_permiso", { p_correo: correo, p_minutos: minutos });
        if (error) return fallo(error);
        await mostrar();
        $("aInfo").textContent = minutos ? "Permiso activado." : "Permiso quitado.";
      };
      return history.back();
    }
    if (a === "temporal") return abrir({ v: "tiempo", activo: cuentas.find((c) => c.correo === p.correo)?.temporal });
    if (a === "si") { despues = p.fn; return history.back(); }
    if (!a) return;
    if (a === "exportar") return exportar().catch(fallo);
    if (a === "limpiar") return limpiar().catch(fallo);
    if (p.correo && cuentas.find((c) => c.correo === p.correo)?.es_yo) return;
    const datos = a === "nuevo" ? { correo: $("aCorreo").value.trim() }
      : a === "minutos" ? { valor: parseInt($("aMin").value, 10) || 0 }
      : { correo: p.correo, id: b.dataset.id };
    const accion = a === "nuevo" ? "autorizar" : a;
    const preguntas = { quitar: "¿Quitar el acceso a esta cuenta?", bloquear: "¿Cambiar el bloqueo de esta cuenta?",
      deshacer: "¿Volver este registro a como estaba antes?", restaurar: "¿Restaurar este miembro?", cerrar_enlaces: "¿Cerrar todos los enlaces compartidos?" };
    if (preguntas[a]) return abrir({ v: "conf", texto: preguntas[a], fn: () => ejecutar(accion, datos) });
    ejecutar(accion, datos);
  }
  $("aPan").onclick = $("aSheet").onclick = clic;

  // Deslizar para volver (sin que la app de fondo también reaccione)
  let toque = null;
  [$("aPan"), $("aSheet")].forEach((el) => {
    el.addEventListener("touchstart", (e) => { e.stopPropagation(); toque = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() }; }, { passive: true });
    el.addEventListener("touchend", (e) => {
      e.stopPropagation();
      const s = toque; toque = null; if (!s) return;
      const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
      if (Math.abs(dx) < 80 || Math.abs(dy) > Math.abs(dx) * 0.5 || Date.now() - s.t > 700 || (dx < 0 && s.x < innerWidth - 40)) return;
      setTimeout(() => { if (ultimoAtras < s.t && pila.length) history.back(); }, 350);
    }, { passive: true });
  });
})();
