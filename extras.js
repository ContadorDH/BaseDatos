// Funciones de escritorio para la PWA: búsqueda inteligente, documento y cumpleaños con "enviados"
(() => {
  if (new URLSearchParams(location.search).toString().includes("invite")) return;

  const CATS = { todo:"Todos", damas:"Damas Dorcas", caballeros:"Caballeros", jovenes:"Jóvenes",
    adolescentes:"Adolescentes", senoritas:"Señoritas", ninos:"Niños", simpatizantes:"Simpatizantes" };
  const MESES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];

  const edad = (m) => {
    if (m.birth_date) {
      const [y, mo, d] = m.birth_date.split("-").map(Number);
      const h = new Date();
      return h.getFullYear() - y - (h.getMonth()+1 < mo || (h.getMonth()+1 === mo && h.getDate() < d) ? 1 : 0);
    }
    return m.age === null || m.age === "" || m.age === undefined ? null : Number(m.age);
  };
  const enCat = (m, c) => {
    const g = (m.gender || "").toLowerCase(), a = edad(m), r = (x, y) => a !== null && a >= x && a <= y;
    return ({ damas: g === "femenino", caballeros: g === "masculino", jovenes: r(13,35), adolescentes: r(12,17),
      senoritas: g === "femenino" && r(12,18), ninos: r(0,11), simpatizantes: !!m.is_sympathizer })[c] ?? true;
  };
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const nombre = (m) => `${m.first_names || ""} ${m.last_names || ""}`.trim();
  const tel = (m) => { const n = String(m.phone || "").replace(/\D/g, ""); return n.length === 10 ? "57" + n : n; };

  const year = new Date().getFullYear();
  const KEY = "wa_sent_" + year;
  const enviados = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const marcar = (id, on) => {
    const s = enviados(); on ? s[id] = Date.now() : delete s[id];
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
  };

  const MSG = "Feliz cumpleaños {nombre}. ¡Dios le bendiga!";
  const elegidos = new Set();
  let verEnviados = false;
  const mensaje = (m) => $("xMsg").value.replaceAll("{nombre}", nombre(m) || "Hermano(a)");
  const delMes = (mes, c) => todos.filter((m) => !["trasladado", "fallecido"].includes(m.estado) && enCat(m, c) && Number((m.birth_date || "").split("-")[1]) === mes)
    .sort((a, b) => a.birth_date.slice(8).localeCompare(b.birth_date.slice(8)));
  // Cumpleañeros del mes elegido que están marcados, tienen teléfono y siguen pendientes
  const porEnviar = () => delMes(+$("xMes").value, $("xCat").value)
    .filter((m) => elegidos.has(String(m.id)) && tel(m) && !enviados()[m.id]);

  // Contador de pendientes del mes actual en "Cumples"
  function contador(lista) {
    const s = enviados(), mes = new Date().getMonth() + 1;
    const n = lista.filter((m) => Number((m.birth_date || "").split("-")[1]) === mes && !s[m.id]).length;
    document.querySelectorAll('button[data-k="cake"]').forEach((b) => {
      let i = b.querySelector(".xBadge");
      if (!i) { if (!n) return; i = document.createElement("i"); i.className = "xBadge"; b.style.position ||= "relative"; b.append(i); }
      if (i.textContent !== String(n)) i.textContent = n;
      i.hidden = !n;
    });
  }

  document.head.insertAdjacentHTML("beforeend", `<style>
  .xBadge{position:absolute;top:4px;right:8px;min-width:20px;height:20px;padding:0 5px;box-sizing:border-box;border-radius:10px;background:#e5484d;color:#fff;font:800 12px/20px system-ui,sans-serif;text-align:center}
  .xBadge[hidden],#xTools[hidden]{display:none!important}
  html body #xPan #xSend{width:100%;background:#25d366!important;color:#06240f!important;font-weight:800}
  html body #xPan #xSend:disabled{opacity:.45}
  #xPan .xSel{display:flex;align-items:center;gap:10px;padding:8px 2px 0}#xPan .xSel input{width:22px;height:22px}
  #xPrev{white-space:pre-wrap;overflow-wrap:anywhere}
  #xBtn{position:fixed;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:900;padding:12px 18px;border:0;border-radius:24px;background:#4c7dff;color:#fff;font-weight:700}
  #xPan{position:fixed;inset:0;z-index:950;background:#0b1020;color:#e9ecf6;overflow:auto;padding:calc(12px + env(safe-area-inset-top)) 12px 40px;display:none}
  #xPan button,#xPan select,#xPan input,#xPan textarea{font:inherit;font-size:16px;padding:10px;border-radius:10px;border:1px solid #ffffff22;background:#121a33;color:#e9ecf6}
  #xPan .f{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}#xPan .f>*{flex:1;min-width:0}
  #xPan .m{border-bottom:1px solid #ffffff18;padding:10px 0;cursor:pointer}#xPan small{color:#9aa4c0}
  </style>`);
  document.body.insertAdjacentHTML("beforeend", `<button id="xBtn">Más funciones</button>
  <div id="xPan">
    <div class="f"><button id="xT1">Búsqueda inteligente</button><button id="xT2">Cumpleaños</button><button id="xX">Cerrar</button></div>
    <div class="f"><select id="xCat">${Object.entries(CATS).map(([k,v]) => `<option value="${k}">${v}</option>`).join("")}</select>
      <select id="xMes">${MESES.map((v,i) => `<option value="${i+1}">${v}</option>`).join("")}</select></div>
    <div class="f"><input id="xQ" placeholder="Nombre o cédula"></div>
    <select id="xEstado" aria-label="Filtrar por estado"><option value="">Todos los estados</option><option value="activo">Activo</option><option value="inactivo">Inactivo</option><option value="trasladado">Trasladado</option><option value="fallecido">Fallecido</option></select>
    <div class="f" id="xMsgBox"><textarea id="xMsg" rows="3">${MSG}</textarea></div>
    <div id="xTools" hidden>
      <div class="f"><button id="xAll">Seleccionar todo</button><button id="xNone">Limpiar</button></div>
      <div class="f"><button id="xVer">Vista previa</button><button id="xHist">Ver enviados</button></div>
      <div class="f"><button id="xSend">Enviar por WhatsApp</button></div>
      <p id="xPrev" hidden></p>
    </div>
    <p id="xInfo"></p><div id="xList"></div>
    <input type="file" id="xFile" accept="image/*,application/pdf" hidden>
  </div>`);

  const $ = (id) => document.getElementById(id);
  let todos = [], modo = 1, docId = null, volverA = 0;

  function pintar() {
    const q = $("xQ").value.trim().toLowerCase(), c = $("xCat").value, mes = +$("xMes").value, s = enviados();
    $("xMes").hidden = $("xMsgBox").hidden = $("xTools").hidden = modo === 1;
    $("xEstado").hidden=modo!==1;
    const base = modo === 1 ? todos.filter((m) => enCat(m, c) && (!$("xEstado").value || m.estado===$("xEstado").value)) : delMes(mes, c);
    const hechos = modo === 2 ? base.filter((m) => s[m.id]).length : 0;
    const lista = base.filter((m) => `${nombre(m)} ${m.identification || ""}`.toLowerCase().includes(q)
      && (modo === 1 || !!s[m.id] === verEnviados));
    $("xInfo").textContent = modo === 1 ? `${lista.length} persona(s)`
      : verEnviados ? `${lista.length} enviado(s)` : `${lista.length} pendiente(s)`;
    $("xList").innerHTML = lista.map((m) => `<div class="m"><b>${esc(nombre(m))}</b><br>
      <small>${esc(m.estado||"Sin estado")} · ${esc([m.identification, edad(m) !== null ? edad(m) + " años" : "", m.phone,
        modo === 2 ? "Día " + m.birth_date.slice(8) : ""].filter(Boolean).join(", "))}</small>
      <div class="f" data-id="${esc(m.id)}">
        ${tel(m) ? `<button data-a="wa">WhatsApp</button>` : ""}
        ${modo === 2 ? `<button data-a="sent">${s[m.id] ? "Enviado ✓ (quitar)" : "Marcar enviado"}</button>`
          : `${m.id_document_url ? `<button data-a="ver">Ver documento</button>` : ""}<button data-a="subir">Subir documento</button>${m.id_document_path ? `<button data-a="borrar">Borrar documento</button>` : ""}`}
      </div>${modo === 2 && !verEnviados && tel(m)
        ? `<label class="xSel"><input type="checkbox" data-sel="${esc(m.id)}" ${elegidos.has(String(m.id)) ? "checked" : ""}> Seleccionar</label>` : ""}
      </div>`).join("");
    $("xHist").textContent = verEnviados ? "Ver pendientes" : `Ver enviados (${hechos})`;
    $("xAll").disabled = $("xNone").disabled = $("xVer").disabled = verEnviados;
    $("xPrev").hidden = true;
    botonEnviar();
    if (todos.length) contador(todos);
  }

  function botonEnviar() {
    const cola = porEnviar();
    $("xSend").disabled = verEnviados || !cola.length;
    $("xSend").textContent = cola.length
      ? `Enviar a ${nombre(cola[0]).split(" ")[0] || "Hermano(a)"} (quedan ${cola.length})` : "Enviar por WhatsApp";
  }

  async function abrir() {
    const { supabase, requireAuth } = window.ipucCtx || {};
    if (!supabase || (await requireAuth()) === false) return;
    $("xPan").style.display = "block";
    $("xInfo").textContent = "Cargando…";
    const { data, error } = await window.ipucTodos(() => supabase.from("members").select("*").order("first_names"));
    if (error) return void ($("xInfo").textContent = "No se pudo cargar: " + error.message);
    todos = data || [];
    pintar();
    if (volverA) { $("xPan").scrollTop = volverA; volverA = 0; }
  }

  $("xBtn").onclick = abrir;
  $("xX").onclick = () => $("xPan").style.display = "none";
  $("xT1").onclick = () => { modo = 1; pintar(); };
  $("xT2").onclick = () => { modo = 2; verEnviados = false; pintar(); };
  $("xMes").value = new Date().getMonth() + 1;
  $("xCat").onchange = $("xMes").onchange = () => { elegidos.clear(); pintar(); };
  $("xEstado").onchange=pintar;
  $("xQ").oninput = pintar;

  try { $("xMsg").value = localStorage.getItem("wa_msg") || MSG; } catch {}
  $("xMsg").oninput = () => { $("xPrev").hidden = true; try { localStorage.setItem("wa_msg", $("xMsg").value); } catch {} };

  // Selecciona lo que se está viendo (respeta el buscador)
  $("xAll").onclick = () => { $("xList").querySelectorAll("[data-sel]").forEach((x) => elegidos.add(x.dataset.sel)); pintar(); };
  $("xNone").onclick = () => { elegidos.clear(); pintar(); };
  $("xHist").onclick = () => { verEnviados = !verEnviados; pintar(); };
  $("xVer").onclick = () => {
    const l = porEnviar();
    $("xPrev").textContent = l.length
      ? l.slice(0, 5).map((m) => `• ${nombre(m)}: ${mensaje(m)}`).join("\n\n") : "Seleccione al menos una persona.";
    $("xPrev").hidden = false;
  };
  // Un chat por toque: el celular no deja abrir varios WhatsApp a la vez
  $("xSend").onclick = () => {
    const m = porEnviar()[0];
    if (!m) return;
    if (!$("xMsg").value.trim()) { $("xPrev").textContent = "Escriba un mensaje primero."; $("xPrev").hidden = false; return; }
    window.open(`https://wa.me/${tel(m)}?text=${encodeURIComponent(mensaje(m))}`, "_blank");
    marcar(m.id, true);
    elegidos.delete(String(m.id));
    pintar();
  };
  $("xList").onchange = (e) => {
    const id = e.target.dataset.sel; if (!id) return;
    e.target.checked ? elegidos.add(id) : elegidos.delete(id);
    $("xPrev").hidden = true;
    botonEnviar();
  };

  $("xList").onclick = (e) => {
    // Tocar la foto, el nombre o los datos (no un botón) abre la ficha
    if (!e.target.closest("button, a, label, input, .f")) {
      const id = e.target.closest(".m")?.querySelector("[data-id]")?.dataset.id;
      const sel = todos.find((x) => String(x.id) === id);
      if (sel && window.ipucCtx.openMember) {
        volverA = $("xPan").scrollTop;
        window.ipucCtx.openMember(sel);
        $("xX").click();
        scrollTo(0, 0);
      }
      return;
    }
    const b = e.target.closest("button[data-a]"); if (!b) return;
    const m = todos.find((x) => String(x.id) === b.parentElement.dataset.id), a = b.dataset.a;
    if (a === "wa") {
      const txt = modo === 2 ? "?text=" + encodeURIComponent(mensaje(m)) : "";
      window.open(`https://wa.me/${tel(m)}${txt}`, "_blank");
    }
    if (a === "sent") { marcar(m.id, !enviados()[m.id]); pintar(); }
    if (a === "ver") window.open(m.id_document_url, "_blank");
    if (a === "borrar") borrarDoc(m);
    if (a === "subir") { docId = m.id; $("xFile").click(); }
  };

  async function borrarDoc(m) {
    if (!await window.ipucCtx.confirmar(`¿Borrar el documento de ${nombre(m)}? No se puede deshacer.`, "Eliminar documento")) return;
    const { supabase } = window.ipucCtx, antes = m.id_document_path;
    const r = await supabase.from("members").update({ id_document_path: null, id_document_url: null }).eq("id", m.id).select().single();
    if (r.error) return void ($("xInfo").textContent = "No tienes permiso o no se pudo borrar.");
    await window.ipucBorrar("member-docs", antes);
    Object.assign(m, r.data);
    pintar();
    $("xInfo").textContent = "Documento borrado.";
  }

  $("xFile").onchange = async () => {
    let file = $("xFile").files[0]; const m = todos.find((x) => x.id === docId);
    if (!file || !m) return;
    const permiso = await window.ipucCtx.supabase.rpc("puedo_editar", { p_id: m.id });
    if (!permiso.data) { $("xFile").value = ""; return void ($("xInfo").textContent = "No tienes permiso para editar este registro."); }
    $("xInfo").textContent = "Preparando documento…";
    // Imagen más grande que la foto de perfil para que el texto se siga leyendo
    if (window.ipucCompress) file = await window.ipucCompress(file, 1600, 0.75);
    const { supabase } = window.ipucCtx;
    if (file.size > 1.5 * 1048576) { $("xFile").value = ""; return void ($("xInfo").textContent = "El archivo sigue pesando más de 1,5 MB. Tómale una foto al documento y súbela."); }
    $("xInfo").textContent = "Subiendo documento…";
    const safe = (t) => String(t).replace(/[^\w.\-]+/g, "_");
    const path = `${safe(m.identification || "unknown")}/${Date.now()}_${safe(file.name)}`;
    const up = await supabase.storage.from("member-docs").upload(path, file);
    if (up.error) return void ($("xInfo").textContent = "No se pudo subir: " + up.error.message);
    const url = supabase.storage.from("member-docs").getPublicUrl(path).data.publicUrl;
    const antes = m.id_document_path;
    const r = await supabase.from("members").update({ id_document_path: path, id_document_url: url }).eq("id", m.id).select().single();
    if (r.error) { await window.ipucBorrar("member-docs", path); return void ($("xInfo").textContent = "No se pudo guardar: " + r.error.message); }
    await window.ipucBorrar("member-docs", antes);
    Object.assign(m, r.data);
    $("xFile").value = "";
    pintar();
    $("xInfo").textContent = "Documento guardado.";
  };

  // Muestra el contador apenas hay sesión, sin abrir la lista
  let contadoEn = 0;
  (function vigilar() {
    const sb = window.ipucCtx?.supabase;
    if (!sb) return void setTimeout(vigilar, 500);
    sb.auth.onAuthStateChange((ev, session) => {
      if (!session) { contadoEn = 0; return contador([]); }
      if (Date.now() - contadoEn < 600000) return;
      contadoEn = Date.now();
      setTimeout(async () => {
        const { data, error } = await window.ipucTodos(() => sb.from("members").select("id,birth_date").not("birth_date", "is", null).not("estado", "in", "(trasladado,fallecido)"));
        if (error) contadoEn = 0; else contador(data || []);
      }, 0);
    });
  })();
})();
