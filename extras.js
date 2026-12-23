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

  document.head.insertAdjacentHTML("beforeend", `<style>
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
    <div class="f" id="xMsgBox"><textarea id="xMsg" rows="3">Feliz cumpleaños {nombre}. ¡Dios le bendiga!</textarea></div>
    <p id="xInfo"></p><div id="xList"></div>
    <input type="file" id="xFile" accept="image/*,application/pdf" hidden>
  </div>`);

  const $ = (id) => document.getElementById(id);
  let todos = [], modo = 1, docId = null, volverA = 0;

  function pintar() {
    const q = $("xQ").value.trim().toLowerCase(), c = $("xCat").value, mes = +$("xMes").value, s = enviados();
    $("xMes").hidden = $("xMsgBox").hidden = modo === 1;
    const lista = todos.filter((m) => enCat(m, c)
      && `${nombre(m)} ${m.identification || ""}`.toLowerCase().includes(q)
      && (modo === 1 || Number((m.birth_date || "").split("-")[1]) === mes));
    if (modo === 2) lista.sort((a,b) => a.birth_date.slice(8).localeCompare(b.birth_date.slice(8)));
    $("xInfo").textContent = `${lista.length} persona(s)`;
    $("xList").innerHTML = lista.map((m) => `<div class="m"><b>${esc(nombre(m))}</b><br>
      <small>${esc([m.identification, edad(m) !== null ? edad(m) + " años" : "", m.phone,
        modo === 2 ? "Día " + m.birth_date.slice(8) : ""].filter(Boolean).join(", "))}</small>
      <div class="f" data-id="${esc(m.id)}">
        ${tel(m) ? `<button data-a="wa">WhatsApp</button>` : ""}
        ${modo === 2 ? `<button data-a="sent">${s[m.id] ? "Enviado ✓ (quitar)" : "Marcar enviado"}</button>`
          : `${m.id_document_url ? `<button data-a="ver">Ver documento</button>` : ""}<button data-a="subir">Subir documento</button>`}
      </div></div>`).join("");
  }

  async function abrir() {
    const { supabase, requireAuth } = window.ipucCtx || {};
    if (!supabase || (await requireAuth()) === false) return;
    $("xPan").style.display = "block";
    $("xInfo").textContent = "Cargando…";
    const { data, error } = await supabase.from("members").select("*").order("first_names").limit(5000);
    if (error) return void ($("xInfo").textContent = "No se pudo cargar: " + error.message);
    todos = data || [];
    pintar();
    if (volverA) { $("xPan").scrollTop = volverA; volverA = 0; }
  }

  $("xBtn").onclick = abrir;
  $("xX").onclick = () => $("xPan").style.display = "none";
  $("xT1").onclick = () => { modo = 1; pintar(); };
  $("xT2").onclick = () => { modo = 2; pintar(); };
  $("xMes").value = new Date().getMonth() + 1;
  $("xCat").onchange = $("xMes").onchange = $("xQ").oninput = pintar;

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
      const txt = modo === 2 ? "?text=" + encodeURIComponent($("xMsg").value.replaceAll("{nombre}", nombre(m))) : "";
      window.open(`https://wa.me/${tel(m)}${txt}`, "_blank");
    }
    if (a === "sent") { marcar(m.id, !enviados()[m.id]); pintar(); }
    if (a === "ver") window.open(m.id_document_url, "_blank");
    if (a === "subir") { docId = m.id; $("xFile").click(); }
  };

  $("xFile").onchange = async () => {
    let file = $("xFile").files[0]; const m = todos.find((x) => x.id === docId);
    if (!file || !m) return;
    const permiso = await window.ipucCtx.supabase.rpc("puedo_editar", { p_id: m.id });
    if (!permiso.data) { $("xFile").value = ""; return void ($("xInfo").textContent = "No tienes permiso para editar este registro."); }
    $("xInfo").textContent = "Preparando documento…";
    // Imagen más grande que la foto de perfil para que el texto se siga leyendo
    if (window.ipucCompress) file = await window.ipucCompress(file, 1600, 0.75);
    const { supabase } = window.ipucCtx;
    $("xInfo").textContent = "Subiendo documento…";
    const safe = (t) => String(t).replace(/[^\w.\-]+/g, "_");
    const path = `${safe(m.identification || "unknown")}/${Date.now()}_${safe(file.name)}`;
    const up = await supabase.storage.from("member-docs").upload(path, file);
    if (up.error) return void ($("xInfo").textContent = "No se pudo subir: " + up.error.message);
    const url = supabase.storage.from("member-docs").getPublicUrl(path).data.publicUrl;
    const r = await supabase.from("members").update({ id_document_path: path, id_document_url: url }).eq("id", m.id).select().single();
    if (r.error) return void ($("xInfo").textContent = "No se pudo guardar: " + r.error.message);
    Object.assign(m, r.data);
    $("xFile").value = "";
    pintar();
    $("xInfo").textContent = "Documento guardado.";
  };
})();
