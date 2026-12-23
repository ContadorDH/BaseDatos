// Gestión de miembros: estado, familias, informe en PDF y cartas
(() => {
  if (new URLSearchParams(location.search).has("invite")) return;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const nom = (m) => `${m.first_names || ""} ${m.last_names || ""}`.trim();
  const ESTADOS = ["activo", "inactivo", "trasladado", "fallecido"];
  const ROLES = ["Esposo", "Esposa", "Padre", "Madre", "Hijo", "Hija", "Otro"];
  const CARTAS = { membresia: "Certificado de membresía", traslado: "Carta de traslado", bautismo: "Certificado de bautismo" };
  const opts = (l, v) => l.map((o) => `<option ${o === v ? "selected" : ""}>${o}</option>`).join("");
  const largo = (f) => f ? new Date(f + "T12:00").toLocaleDateString("es-CO", { dateStyle: "long" }) : "";
  const hoy = () => new Date().toLocaleDateString("en-CA");
  let todos = [], sel = null;

  document.head.insertAdjacentHTML("beforeend", `<style>
  #fPan{position:fixed;inset:0;z-index:955;display:none;overflow:auto;background:var(--bg);color:var(--text);padding:calc(14px + env(safe-area-inset-top)) 16px 40px}
  #fPan>*{max-width:560px;margin:0 auto 10px}
  #fPan input,#fPan select,#fPan textarea,#fPan button{font:inherit;font-size:16px;width:100%;box-sizing:border-box;padding:12px;border-radius:14px;border:1px solid var(--border);background:var(--card);color:var(--text);margin-bottom:8px}
  #fPan .p{background:var(--accent);color:#fff;border:0;font-weight:700}
  #fPan h2,#fPan h3{margin:8px 0}
  </style>`);
  document.body.insertAdjacentHTML("beforeend", `<button id="fOpen" hidden></button>
  <div id="fPan"><div><button id="fBack">← Volver</button></div><div id="fBody"></div><p id="fInfo"></p></div>`);
  const info = (t) => $("fInfo").textContent = t;
  const cerrar = () => $("fPan").style.display = "none";
  const atras = () => sel ? inicio() : cerrar();
  window.kGestionAtras = () => { if ($("fPan").style.display !== "block") return false; atras(); return true; };
  $("fBack").onclick = atras;
  ["touchstart", "touchend"].forEach((ev) => $("fPan").addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));

  async function abrir() {
    const { supabase, requireAuth } = window.ipucCtx;
    if ((await requireAuth()) === false) return;
    $("fPan").style.display = "block"; $("fBody").innerHTML = ""; info("Cargando…");
    const r = await window.ipucTodos(() => supabase.from("members").select("*").order("first_names"));
    if (r.error) return info("No se pudo cargar: " + r.error.message);
    todos = r.data; inicio();
  }
  $("fOpen").onclick = abrir;

  function inicio() {
    sel = null; info("");
    $("fBody").innerHTML = `<h2>Gestión</h2><h3>Informe para el pastor</h3><input id="fMes" type="month" value="${hoy().slice(0, 7)}"><button class="p" id="fPdf">Descargar informe en PDF</button>
      <h3>Estado, familia y cartas</h3><select id="fFil"><option value="">Todos los estados</option>${opts(ESTADOS)}</select><input id="fQ" placeholder="Buscar por nombre o cédula"><div id="fRes"></div>`;
    const buscar = () => {
      const q = $("fQ").value.toLowerCase(), e = $("fFil").value;
      const l = todos.filter((m) => (!e || m.estado === e) && `${nom(m)} ${m.identification || ""}`.toLowerCase().includes(q));
      $("fRes").innerHTML = `<p>${l.length} persona(s)</p>` + l.slice(0, 50).map((m) => `<button data-id="${m.id}">${esc(nom(m))} (${m.estado})</button>`).join("");
    };
    $("fQ").oninput = $("fFil").onchange = buscar;
    $("fRes").onclick = (e) => { const id = e.target.dataset.id; if (id) ficha(todos.find((m) => m.id === id)); };
    $("fPdf").onclick = () => informe($("fMes").value || hoy().slice(0, 7)).catch((e) => info(e.message));
    buscar();
  }

  async function guardar(m, cambios) {
    const sb = window.ipucCtx.supabase;
    const r = await sb.from("members").update(cambios).eq("id", m.id).select().single();
    if (r.error) throw new Error("No tienes permiso para editar a " + nom(m) + " o no hay conexión.");
    Object.assign(m, r.data);
  }

  function ficha(m) {
    sel = m; info("");
    const fam = m.family_id ? todos.filter((x) => x.family_id === m.family_id && x.id !== m.id) : [];
    $("fBody").innerHTML = `<h2>${esc(nom(m))}</h2>
      <h3>Estado</h3><select id="fEst">${opts(ESTADOS, m.estado)}</select><input id="fNota" placeholder="Nota (ej. iglesia a la que se trasladó)" value="${esc(m.estado_nota)}">
      <h3>Familia</h3><label>Parentesco en el hogar<select id="fRol"><option value="">Sin indicar</option>${opts(ROLES, m.family_role)}</select></label>
      <button class="p" id="fSave">Guardar estado y parentesco</button>
      ${fam.map((x) => `<button data-ver="${x.id}">${esc(nom(x))} (${esc(x.family_role || "familiar")})</button>`).join("") || "<p>Sin familiares relacionados.</p>"}
      <input id="fFam" list="fLista" placeholder="Agregar familiar: escribe el nombre"><datalist id="fLista">${todos.filter((x) => x.id !== m.id).map((x) => `<option value="${esc(nom(x))} · ${esc(x.identification)}">`).join("")}</datalist>
      <select id="fFamRol">${opts(ROLES)}</select><button id="fAdd">Agregar a la familia</button>
      ${m.family_id ? `<button id="fDel">Sacar de esta familia</button>` : ""}
      <h3>Cartas y certificados</h3><select id="fTipo">${Object.entries(CARTAS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select><button class="p" id="fCarta">Preparar documento</button><div id="fDoc"></div>`;
    const hacer = (fn) => async () => { try { info("Guardando…"); await fn(); ficha(m); info("Guardado."); } catch (e) { info(e.message); } };
    $("fSave").onclick = hacer(() => guardar(m, { estado: $("fEst").value, estado_nota: $("fNota").value.trim() || null, family_role: $("fRol").value || null }));
    $("fAdd").onclick = hacer(async () => {
      const x = todos.find((y) => y.id !== m.id && `${nom(y)} · ${y.identification}` === $("fFam").value);
      if (!x) throw new Error("Elige una persona de la lista.");
      if (x.family_id && x.family_id !== m.family_id && m.family_id) throw new Error("Esa persona ya está en otra familia. Sácala primero.");
      const fid = m.family_id || x.family_id || crypto.randomUUID(), rol = $("fFamRol").value;
      for (const p of [m, x]) if (!(await window.ipucCtx.supabase.rpc("puedo_editar", { p_id: p.id })).data) throw new Error("No tienes permiso para editar a " + nom(p));
      await guardar(m, { family_id: fid });
      await guardar(x, { family_id: fid, family_role: rol });
    });
    if ($("fDel")) $("fDel").onclick = hacer(() => guardar(m, { family_id: null, family_role: null }));
    $("fBody").querySelectorAll("[data-ver]").forEach((b) => b.onclick = () => ficha(todos.find((x) => x.id === b.dataset.ver)));
    $("fCarta").onclick = () => carta(m, $("fTipo").value);
    $("fPan").scrollTop = 0;
  }

  async function pdf() {
    if (!window.jspdf) await new Promise((ok, mal) => {
      const s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
      s.onload = ok; s.onerror = () => { s.remove(); mal(new Error("No se pudo cargar el generador de PDF. Revisa la conexión.")); };
      document.head.append(s);
    });
    return new window.jspdf.jsPDF({ format: "letter", unit: "mm" });
  }
  function escribir(d, texto, y, tam = 12) {
    d.setFontSize(tam);
    for (const l of d.splitTextToSize(texto, 170)) {
      if (y > 260) { d.addPage(); y = 25; }
      d.text(l, 23, y); y += tam * 0.55;
    }
    return y;
  }
  const iglesia = () => { try { return JSON.parse(localStorage.getItem("f_iglesia")) || {}; } catch { return {}; } };

  async function informe(mes) {
    const d = await pdf(), act = todos.filter((m) => m.estado === "activo");
    const edad = (m) => window.ipucEdad(m.birth_date) ?? m.age;
    const rango = (a, b) => (m) => { const e = edad(m); return e !== null && e !== "" && e >= a && e <= b; };
    const n = (f, l = act) => l.filter(f).length;
    const nuevos = todos.filter((m) => new Date(m.created_at).toLocaleDateString("en-CA").startsWith(mes));
    let y = escribir(d, "Informe de membresía", 25, 18);
    y = escribir(d, `${iglesia().nombre || ""}\nMes: ${mes}. Generado el ${largo(hoy())}.`, y + 2);
    const bloque = (t, filas) => { y = escribir(d, t, y + 6, 14); filas.forEach(([k, v]) => y = escribir(d, `${k}: ${v}`, y + 1)); };
    bloque("Estado", [["Total registrados", todos.length], ...ESTADOS.map((e) => [e[0].toUpperCase() + e.slice(1), n((m) => m.estado === e, todos)])]);
    bloque("Miembros activos por categoría", [
      ["Damas Dorcas", n((m) => m.gender === "Femenino")], ["Caballeros", n((m) => m.gender === "Masculino")],
      ["Jóvenes (13 a 35)", n(rango(13, 35))], ["Adolescentes (12 a 17)", n(rango(12, 17))],
      ["Señoritas (12 a 18)", n((m) => m.gender === "Femenino" && rango(12, 18)(m))], ["Niños (0 a 11)", n(rango(0, 11))],
      ["Simpatizantes", n((m) => m.is_sympathizer)]]);
    bloque("Vida espiritual (activos)", [["Bautizados (con fecha)", n((m) => m.baptism_date)], ["Con Espíritu Santo (con fecha)", n((m) => m.holy_spirit_date)], ["Familias relacionadas", new Set(act.map((m) => m.family_id).filter(Boolean)).size]]);
    bloque(`Registrados en el mes: ${nuevos.length}`, nuevos.map((m, i) => [i + 1, nom(m)]));
    d.save(`informe_${mes}.pdf`);
  }

  function carta(m, tipo) {
    if (tipo === "bautismo" && !m.baptism_date) return info("Esta persona no tiene fecha de bautismo en su ficha.");
    const c = iglesia(), quien = `${nom(m)}, con documento de identidad ${m.identification}`;
    const texto = {
      membresia: `Se certifica que ${quien}, es miembro de nuestra congregación${m.membership_date ? " desde el " + largo(m.membership_date) : ""}.`,
      traslado: `Por medio de la presente informamos que ${quien}, miembro de nuestra congregación, se traslada a ${m.estado_nota || "________"}. Lo recomendamos para que sea recibido como hermano en la fe.`,
      bautismo: `Se certifica que ${quien}, fue bautizado(a) en el nombre de Jesús el ${largo(m.baptism_date)}${m.event_place ? " en " + m.event_place : ""}${m.officiant_pastor ? ", oficiado por " + m.officiant_pastor : ""}.`,
    }[tipo] + "\n\nSe expide a solicitud del interesado.";
    $("fDoc").innerHTML = `<input id="fIgl" placeholder="Nombre de la congregación" value="${esc(c.nombre)}"><input id="fPas" placeholder="Nombre del pastor" value="${esc(c.pastor)}"><textarea id="fTxt" rows="9">${esc(texto)}</textarea><button class="p" id="fGen">Descargar PDF</button>`;
    $("fGen").onclick = async () => {
      const nombre = $("fIgl").value.trim(), pastor = $("fPas").value.trim();
      if (!nombre || !pastor) return info("Escribe la congregación y el pastor.");
      try { localStorage.setItem("f_iglesia", JSON.stringify({ nombre, pastor })); } catch {}
      try {
        const d = await pdf();
        let y = escribir(d, nombre, 28, 16);
        y = escribir(d, largo(hoy()), y + 4);
        y = escribir(d, CARTAS[tipo], y + 14, 15);
        y = escribir(d, $("fTxt").value, y + 8);
        escribir(d, `______________________________\n${pastor}\nPastor`, y + 30);
        d.save(`${tipo}_${m.identification}.pdf`);
      } catch (e) { info(e.message); }
    };
  }

  // Entrada "Gestión" en el menú del perfil
  (function menu() {
    const c = document.querySelector("#kUser .card2");
    if (!c) return void setTimeout(menu, 500);
    const b = document.createElement("button"), salir = c.querySelector('[data-k="btnLogout"]');
    b.type = "button"; b.dataset.k = "fOpen"; b.textContent = "Gestión de miembros";
    if (salir) { b.className = salir.className; salir.before(b); } else c.append(b);
  })();
})();
