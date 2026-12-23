// Gestión de miembros: estado, familias, informe en PDF y cartas
(() => {
  if (new URLSearchParams(location.search).has("invite")) return;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const nom = (m) => `${m.first_names || ""} ${m.last_names || ""}`.trim();
  const ESTADOS = ["activo", "inactivo", "trasladado", "fallecido"];
  const ROLES = ["Papá o esposo", "Mamá o esposa", "Hijo", "Hija", "Abuelo o abuela", "Otro familiar"];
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
  document.body.insertAdjacentHTML("beforeend", `<div id="fPan"><div><button id="fBack">← Volver</button></div><div id="fBody"></div><p id="fInfo"></p></div>`);
  const info = (t) => $("fInfo").textContent = t;
  const cerrar = () => $("fPan").style.display = "none";
  const atras = () => sel ? inicio() : cerrar();
  window.kGestionAtras = () => { if ($("fPan").style.display !== "block") return false; atras(); return true; };
  $("fBack").onclick = atras;
  ["touchstart", "touchend"].forEach((ev) => $("fPan").addEventListener(ev, (e) => e.stopPropagation(), { passive: true }));

  const plano = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const TIT = { estado: "Estado del miembro", familia: "Familias", cartas: "Cartas y certificados", informe: "Informe para el pastor", optimizar: "Optimizar archivos" };
  let pant = "";
  async function abrir(p) {
    const { supabase, requireAuth } = window.ipucCtx;
    if ((await requireAuth()) === false) return;
    pant = p; sel = null;
    $("fPan").style.display = "block"; $("fBody").innerHTML = ""; info("Cargando…");
    const r = await window.ipucTodos(() => supabase.from("members").select("*").order("first_names"));
    if (r.error) return info("No se pudo cargar: " + r.error.message);
    todos = r.data; inicio();
  }
  // Buscador: filtra mientras se escribe y se elige tocando el nombre
  function buscador(caja, lista, elegir) {
    caja.innerHTML = `<input type="search" placeholder="Escribe nombre o cédula"><div></div>`;
    const [q, res] = caja.children;
    const ver = () => {
      const l = lista.filter((m) => plano(`${nom(m)} ${m.identification}`).includes(plano(q.value)));
      res.innerHTML = l.slice(0, 8).map((m) => `<button data-id="${m.id}">${esc(nom(m))} · ${esc(m.identification)}</button>`).join("") +
        `<p>${l.length > 8 ? l.length + " resultados. Escribe más para afinar." : l.length ? "" : "Sin resultados. La persona debe estar registrada."}</p>`;
    };
    q.oninput = ver;
    res.onclick = (e) => { const id = e.target.dataset.id; if (id) elegir(lista.find((m) => m.id === id)); };
    ver();
  }
  function inicio() {
    sel = null; info("");
    $("fBody").innerHTML = `<h2>${TIT[pant]}</h2><div id="fCont"></div>`;
    if (pant === "informe") {
      $("fCont").innerHTML = `<input id="fMes" type="month" value="${hoy().slice(0, 7)}"><button class="p" id="fPdf">Descargar informe en PDF</button>`;
      $("fPdf").onclick = () => informe($("fMes").value || hoy().slice(0, 7)).catch((e) => info(e.message));
    } else if (pant === "optimizar") {
      $("fCont").innerHTML = `<p>Comprime las fotos y documentos ya guardados. Se reemplazan los originales y no se puede deshacer: descarga antes una copia de los que quieras conservar.</p><button class="p" id="fOpt">Comprimir archivos guardados</button>`;
      $("fOpt").onclick = optimizar;
    } else buscador($("fCont"), todos, ficha);
  }

  async function optimizar() {
    if (!confirm("¿Reemplazar las fotos y documentos por versiones comprimidas?")) return;
    const sb = window.ipucCtx.supabase, btn = $("fOpt");
    btn.disabled = true;
    let cambios = 0, ahorro = 0, fallos = 0;
    for (const [i, m] of todos.entries()) {
      info(`Revisando ${i + 1} de ${todos.length}. No cierres esta pantalla.`);
      for (const [bucket, campo, url, lado] of [["member-photos", "photo_path", "photo_url", 640], ["member-docs", "id_document_path", "id_document_url", 1400]]) {
        const ruta = m[campo]; if (!ruta) continue;
        try {
          const bajada = await sb.storage.from(bucket).download(ruta);
          if (bajada.error) throw bajada.error;
          const viejo = bajada.data;
          if (viejo.size < (lado > 1000 ? 300 : 100) * 1024) continue;
          const pdf = /\.pdf/i.test(ruta);
          const nuevo = await window.ipucCompress(new File([viejo], pdf ? "doc.pdf" : "img.jpg", { type: pdf ? "application/pdf" : "image/jpeg" }), lado > 1000 ? 1400 : 1000);
          if (nuevo.size > viejo.size * 0.8) continue;
          const destino = `${ruta.split("/").slice(0, -1).join("/") || "opt"}/${Date.now()}_opt.${pdf ? "pdf" : "jpg"}`;
          const up = await sb.storage.from(bucket).upload(destino, nuevo);
          if (up.error) throw up.error;
          try { await guardar(m, { [campo]: destino, [url]: sb.storage.from(bucket).getPublicUrl(destino).data.publicUrl }); }
          catch (e) { await window.ipucBorrar(bucket, destino); throw e; }
          await window.ipucBorrar(bucket, ruta);
          cambios++; ahorro += viejo.size - nuevo.size;
        } catch (e) { console.warn(ruta, e); fallos++; }
      }
    }
    btn.disabled = false;
    info(`Listo: ${cambios} archivo(s) comprimidos, ${(ahorro / 1048576).toFixed(1)} MB liberados${fallos ? `, ${fallos} con error` : ""}.`);
  }

  async function guardar(m, cambios) {
    const sb = window.ipucCtx.supabase;
    const r = await sb.from("members").update(cambios).eq("id", m.id).select().single();
    if (r.error) throw new Error("No tienes permiso para editar a " + nom(m) + " o no hay conexión.");
    Object.assign(m, r.data);
  }

  function ficha(m) {
    sel = m; info("");
    $("fBody").innerHTML = `<h2>${TIT[pant]}</h2><h3>${esc(nom(m))}</h3><div id="fCont"></div>`;
    const c = $("fCont");
    const hacer = async (fn) => { try { info("Guardando…"); await fn(); ficha(m); info("Guardado."); } catch (e) { info(e.message); } };
    const roles = (v) => `<option value="">Elige una opción</option>` + opts(v && !ROLES.includes(v) ? [v, ...ROLES] : ROLES, v);
    if (pant === "estado") {
      c.innerHTML = `<select id="fEst">${opts(ESTADOS, m.estado)}</select><input id="fNota" placeholder="Nota (ej. iglesia a la que se trasladó)" value="${esc(m.estado_nota)}"><button class="p" id="fSave">Guardar estado</button>`;
      $("fSave").onclick = () => hacer(() => guardar(m, { estado: $("fEst").value, estado_nota: $("fNota").value.trim() || null }));
    } else if (pant === "familia") {
      const fam = m.family_id ? [m, ...todos.filter((x) => x.family_id === m.family_id && x.id !== m.id)] : [m];
      c.innerHTML = `<p>Indica qué es cada persona dentro de su casa. Ejemplo: Carlos es "Papá o esposo" y Ana es "Hija".</p>` +
        fam.map((x) => `<label>¿Qué es ${esc(nom(x))} en el hogar?<select data-rol="${x.id}">${roles(x.family_role)}</select></label>`).join("") +
        `<h3>Agregar un familiar</h3><div id="fBus"></div><div id="fNuevo"></div>${m.family_id ? `<button id="fDel">Sacar a ${esc(m.first_names)} de esta familia</button>` : ""}`;
      c.querySelectorAll("[data-rol]").forEach((s) => s.onchange = () => hacer(() => guardar(todos.find((x) => x.id === s.dataset.rol), { family_role: s.value || null })));
      buscador($("fBus"), todos.filter((x) => !fam.includes(x)), (x) => {
        $("fNuevo").innerHTML = `<label>¿Qué es ${esc(nom(x))} en el hogar?<select id="fFamRol">${roles()}</select></label><button class="p" id="fAdd">Agregar a la familia</button>`;
        $("fAdd").onclick = () => hacer(async () => {
          const rol = $("fFamRol").value;
          if (!rol) throw new Error("Elige qué es en el hogar.");
          if (x.family_id && m.family_id) throw new Error("Esa persona ya está en otra familia. Sácala primero.");
          for (const p of [m, x]) if (!(await window.ipucCtx.supabase.rpc("puedo_editar", { p_id: p.id })).data) throw new Error("No tienes permiso para editar a " + nom(p));
          const fid = m.family_id || x.family_id || crypto.randomUUID();
          await guardar(m, { family_id: fid });
          await guardar(x, { family_id: fid, family_role: rol });
        });
        $("fNuevo").scrollIntoView({ block: "center" });
      });
      if ($("fDel")) $("fDel").onclick = () => hacer(() => guardar(m, { family_id: null, family_role: null }));
    } else {
      c.innerHTML = `<select id="fTipo">${Object.entries(CARTAS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select><button class="p" id="fCarta">Preparar documento</button><div id="fDoc"></div>`;
      $("fCarta").onclick = () => carta(m, $("fTipo").value);
    }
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

  // Cada función tiene su propia entrada en el menú del perfil
  (function menu() {
    const c = document.querySelector("#kUser .card2");
    if (!c) return void setTimeout(menu, 500);
    const salir = c.querySelector('[data-k="btnLogout"]');
    const poner = (p) => {
      const oculto = document.createElement("button"), b = document.createElement("button");
      oculto.id = "f_" + p; oculto.hidden = true; oculto.onclick = () => abrir(p); document.body.append(oculto);
      b.type = "button"; b.dataset.k = "f_" + p; b.textContent = TIT[p];
      if (salir) { b.className = salir.className; salir.before(b); } else c.append(b);
    };
    ["estado", "familia", "cartas", "informe"].forEach(poner);
    // Optimizar solo para el superadministrador
    const sb = window.ipucCtx.supabase;
    let puesto = false;
    sb.auth.onAuthStateChange((ev, ses) => setTimeout(async () => {
      if (!ses || puesto || (await sb.rpc("es_super")).data !== true) return;
      if (!puesto) { puesto = true; poner("optimizar"); }
    }, 0));
  })();
})();
