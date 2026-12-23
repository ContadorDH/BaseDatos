// Gestión de miembros: estado, familias, informe en PDF y cartas
(() => {
  if (new URLSearchParams(location.search).has("invite")) return;
  const $ = (id) => document.getElementById(id);
  const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const nom = (m) => `${m.first_names || ""} ${m.last_names || ""}`.trim();
  const ESTADOS = ["activo", "inactivo", "trasladado", "fallecido"];
  const ROLES = ["Papá", "Mamá", "Esposo", "Esposa", "Hijo", "Hija", "Abuelo", "Abuela", "Nieto", "Nieta", "Hermano", "Hermana", "Otro familiar"];
  const CARTAS = { membresia: "Certificado de membresía", traslado: "Carta de traslado", bautismo: "Certificado de bautismo" };
  const opts = (l, v) => l.map((o) => `<option ${o === v ? "selected" : ""}>${esc(o)}</option>`).join("");
  const largo = (f) => f ? new Date(f + "T12:00").toLocaleDateString("es-CO", { dateStyle: "long" }) : "";
  const hoy = () => new Date().toLocaleDateString("sv-SE",{timeZone:"America/Bogota"});
  let todos = [], sel = null;

  document.head.insertAdjacentHTML("beforeend", `<style>
  #fPan{position:fixed;inset:0;z-index:990;overscroll-behavior:contain;font-family:system-ui;display:none;overflow:auto;background:var(--bg);color:var(--text);padding:calc(14px + env(safe-area-inset-top)) 16px 40px}
  #fPan>*{max-width:560px;margin:0 auto 10px}
  #fPan input,#fPan select,#fPan textarea,#fPan button{font:inherit;font-size:16px;width:100%;box-sizing:border-box;padding:12px;border-radius:14px;border:1px solid var(--border);background:var(--card);color:var(--text);margin-bottom:8px}
  #fPan .p{background:var(--accent);color:#fff;border:0;font-weight:700}
  #fPan h2,#fPan h3{margin:8px 0}
  #fBody{padding:18px;background:var(--card);border:1px solid var(--border);border-radius:20px;overflow-wrap:anywhere}
  #fPan h2{font-size:22px;margin:0 0 18px}
  #fPan h3{font-size:17px;margin:14px 0}
  #fPan p,#fPan small{color:var(--muted);line-height:1.5}
  #fPan label{font-size:15px;font-weight:600;color:var(--text)}
  #fPan select{margin-top:6px;font-weight:400}
  #fPan option{background:var(--card);color:var(--text)}
  #fPan button{cursor:pointer}
  #fPan button[data-id]{display:grid;gap:4px;text-align:left;font-weight:600;overflow-wrap:anywhere}
  #fPan button[data-id]:hover,#fPan button[data-id]:active{background:var(--soft);border-color:var(--accent)}
  #fPan :focus-visible{outline:2px solid var(--accent);outline-offset:1px}
  #fPan #fDel{color:var(--danger);margin-top:16px}
  #fPan>div:first-child{position:sticky;top:0;background:var(--bg);z-index:1}
  #fPan #fBack{text-align:left;color:var(--accent);font-weight:700}
  #fPan [hidden]{display:none}
  </style>`);
  document.body.insertAdjacentHTML("beforeend", `<div id="fPan"><div><button id="fBack">← Volver</button></div><div id="fBody"></div><p id="fInfo" role="status"></p></div>`);
  const info = (t) => $("fInfo").textContent = t;
  // Cada paso conserva la vista anterior y consume una entrada al volver.
  const pasos = [];
  let sesion = 0, comprimiendo = false;
  function paso(volver) {
    pasos.push(volver);
    history.pushState({ k: "home", gestion: pasos.length, sesion }, "");
  }
  window.kGestionAtras = (estado) => {
    if (!pasos.length) return false;
    const nivel = estado?.sesion === sesion ? estado.gestion : 0;
    while (pasos.length > nivel) pasos.pop()();
    return true;
  };
  $("fBack").onclick = () => history.back();
  async function confirmar(mensaje, titulo, accion) {
    let cancelado = false, continuar;
    const regreso = new Promise(resolve => continuar = resolve);
    paso(() => {
      cancelado = $("confirmContenedor").classList.contains("mostrar");
      if (cancelado) $("confirmNo").click();
      continuar();
    });
    const ok = await window.ipucCtx.confirmar(mensaje, titulo, accion);
    if (!cancelado) history.back();
    await regreso;
    return ok && !cancelado;
  }

  const plano = (t) => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const TIT = { estado: "Estado del miembro", inactivos:"Miembros inactivos", familia: "Familias", cartas: "Cartas y certificados", informe: "Informe para el pastor", uso: "Almacenamiento", optimizar: "Optimizar archivos" };
  let pant = "";
  async function abrir(p) {
    const { supabase, requireAuth } = window.ipucCtx;
    if ((await requireAuth()) === false) return;
    const admin = ["uso","optimizar"].includes(p);
    const origen = $(admin ? "aPan" : "kUser");
    const visible = () => admin ? origen?.style.display === "block" : origen.classList.contains("on");
    if (pasos.length || !visible()) return;
    const actual = ++sesion;
    origen.inert = true;
    paso(() => {
      clearTimeout(vencimiento); limiteLocal=0; repintar=null;
      $("fBack").onclick=()=>history.back();
      origen.inert = false;
      $("fPan").style.display = "none";
      $("fBody").replaceChildren();
      sel = null;
    });
    pant = p; sel = null;
    $("fPan").style.visibility = ""; $("fPan").style.display = "block"; $("fBody").innerHTML = ""; info("Cargando…");
    $("fBody").innerHTML="<h2>"+TIT[p]+"</h2>";
    if (!await permitido(p) || !pasos.length || sesion!==actual) return;
    if (p === "uso") return inicio();
    const basico="id,first_names,last_names,identification";
    const campos={
      estado:basico+",phone,estado,estado_fecha,estado_nota,estado_destino",
      familia:basico+",family_id,family_role",
      cartas:basico+",baptism_date,membership_date,estado_nota,estado_destino,event_place,officiant_pastor",
      informe:"id,first_names,last_names,estado,birth_date,age,created_at,gender,is_sympathizer,baptism_date,holy_spirit_date,family_id",
      optimizar:"id,first_names,last_names,photo_path,id_document_path"
    };
    const r = await window.ipucTodos(() => {
      const q=supabase.from("members").select(campos[p]||campos.estado).order("first_names");
      return p==="inactivos"?q.eq("estado","inactivo"):q;
    });
    if (!pasos.length || sesion !== actual) return;
    if (r.error) return info("No se pudo cargar: " + r.error.message);
    todos = r.data; inicio();
  }
  // Buscador: filtra mientras se escribe y se elige tocando el nombre
  function buscador(caja, lista, elegir) {
    caja.innerHTML = `<input type="search" aria-label="Buscar por nombre o cédula" placeholder="Buscar por nombre o cédula" autocomplete="off"><div aria-live="polite"></div>`;
    const [q, res] = caja.children;
    const indice = lista.map(m => ({ m, nombre: plano(nom(m)), doc: String(m.identification ?? "").replace(/[^0-9]/g, "") }));
    q.oninput = () => {
      const texto = plano(q.value.trim());
      if (!texto) return res.replaceChildren();
      const numeros = /^[0-9. -]+$/.test(texto) && texto.replace(/[^0-9]/g, "");
      const partes = texto.split(/\s+/);
      const l = indice.filter(x => numeros ? x.doc.includes(numeros) : partes.every(p => x.nombre.includes(p)));
      res.innerHTML = l.slice(0, 8).map(({m}) => `<button type="button" data-id="${esc(m.id)}">${esc(nom(m))}<small>${m.identification ? "Cédula " + esc(m.identification) : "Sin cédula registrada"}</small></button>`).join("") +
        (l.length > 8 ? `<p>8 de ${l.length} coincidencias. Escribe más para precisar.</p>` : l.length ? "" : "<p>Sin coincidencias. Revisa el nombre o la cédula.</p>");
    };
    res.onclick = e => {
      const boton = e.target.closest("[data-id]");
      if (boton) elegir(lista.find(m => String(m.id) === boton.dataset.id));
    };
  }
  function inicio() {
    sel = null; info("");
    $("fBody").innerHTML = `<h2>${TIT[pant]}</h2><div id="fCont"></div>`;
    if (pant === "uso") {
      $("fCont").innerHTML = '<div id="fDatos" aria-live="polite"></div><button class="p" id="fActualizar">Actualizar</button>';
      $("fActualizar").onclick = medir;
      medir();
    } else if (pant === "informe") {
      $("fCont").innerHTML = `<input id="fMes" type="month" value="${hoy().slice(0, 7)}"><button class="p" id="fPdf">Descargar informe en PDF</button>`;
      $("fPdf").onclick = () => informe($("fMes").value || hoy().slice(0, 7)).catch((e) => info(e.message));
    } else if (pant === "optimizar") {
      $("fCont").innerHTML = `<p>Comprime las fotos y documentos ya guardados. Se reemplazan los originales y no se puede deshacer: descarga antes una copia de los que quieras conservar.</p><button class="p" id="fOpt">Comprimir archivos guardados</button>`;
      $("fOpt").onclick = optimizar;
    } else if (pant==="estado" || pant==="inactivos") {
      const seguimiento=pant==="inactivos";
      $("fCont").innerHTML=`<p>${seguimiento?"Seguimiento pastoral · Selecciona una persona para consultar su ficha o registrar su regreso.":"Busca una persona para consultar su historial o registrar un cambio."}</p>
        <details><summary>¿Qué significa cada estado?</summary>${ESTADOS.map(e=>`<p><b>${e}</b> · ${guia[e]}</p>`).join("")}</details><br><div id="fBusca"></div>`;
      if (!seguimiento) return buscador($("fBusca"),todos,ficha);
      $("fBusca").innerHTML='<input type="search" placeholder="Nombre o cédula" aria-label="Buscar inactivos"><p role="status"></p><div></div><button>Mostrar más</button>';
      const [q,total,lista,mas]=$("fBusca").children;
      let limite=15;
      const pintar=()=>{
        const encontrados=todos.filter(m=>m.estado==="inactivo" && plano(nom(m)+" "+m.identification).includes(plano(q.value.trim())));
        total.textContent=encontrados.length+" personas inactivas";
        lista.innerHTML=encontrados.slice(0,limite).map(m=>`<button data-id="${esc(m.id)}">${esc(nom(m))}<small>${esc(m.phone||"Sin teléfono")} · ${m.estado_fecha?largo(m.estado_fecha):"Sin fecha registrada"}</small></button>`).join("");
        mas.hidden=encontrados.length<=limite;
      };
      lista.onclick=e=>{const b=e.target.closest("button");if(b) ficha(todos.find(m=>String(m.id)===b.dataset.id));};
      q.oninput=()=>{limite=15;pintar();};
      mas.onclick=()=>{limite+=15;pintar();};
      repintar=pintar;
      pintar();
    } else buscador($("fCont"), todos, ficha);
  }

  const cuota = 1000000000;
  const formato = n => n.toLocaleString("es-CO", {maximumFractionDigits:2});
  const mb = n => formato(n / 1e6) + " MB";
  let lectura = 0, ultima = 0;

  async function medir() {
    const boton = $("aUso");
    if (!boton) return;
    const turno = ++lectura;
    ultima = Date.now();
    const panel = $("fDatos");
    if (panel) panel.textContent = "Consultando almacenamiento…";
    try {
      const { data:d, error } = await window.ipucCtx.supabase.rpc("kabod_uso_v1");
      if (turno !== lectura || !boton.isConnected) return;
      if (error || !Number.isFinite(d?.total) || d.incompletos) throw Error();
      const libre = Math.max(0, cuota - d.total);
      const porcentaje = formato(Math.floor(d.total * 1000 / cuota) / 10) + " %";
      const alerta = d.total >= cuota * 0.9;
      boton.textContent = (alerta ? "⚠ " : "") + "Almacenamiento · " + porcentaje;
      boton.style.color = alerta ? "var(--danger)" : "";
      if (alerta) boton.textContent += " · Quedan " + mb(libre);
      if (!panel?.isConnected) return;
      const promedio = (d.mediaFoto || 60000) + (d.mediaDoc || 250000);
      const cantidad = Math.floor(libre / promedio);
      panel.innerHTML = `
        ${alerta ? '<p role="alert" style="color:var(--danger)"><strong>Has alcanzado el 90 % o más del espacio disponible.</strong></p>' : ""}
        <h3>${porcentaje} utilizado</h3>
        <progress aria-label="Uso del almacenamiento" style="width:100%;height:18px;accent-color:var(--${alerta ? "danger":"accent"})" max="${cuota}" value="${d.total}"></progress>
        <p>${mb(d.total)} de 1 GB · ${mb(libre)} libres</p>
        <p>Fotos · ${mb(d.fotos)}<br>Documentos · ${mb(d.docs)}<br>Otros · ${mb(d.total-d.fotos-d.docs)}</p>
        <h3>≈ ${formato(cantidad)} miembros adicionales</h3>
        <p>Una foto y un documento por persona, con un promedio de ${formato(promedio/1000)} KB. Se usan los archivos vinculados a fichas activas.${!d.mediaFoto || !d.mediaDoc ? " Para categorías sin datos se usan los objetivos de compresión." : ""}</p>
        <small>Estimación para este proyecto con 1 GB. Otros proyectos de la organización pueden compartir la cuota.</small>
        <h3>Posibles archivos huérfanos</h3>
        <p>${formato(d.sinFoto)} fotos y ${formato(d.sinDoc)} documentos · ${mb(d.sinUso)}</p>
        <small>Sin vínculo detectado en fichas, papelera o historial y con más de 24 horas. Este panel no elimina archivos.</small>
        <p>Actualizado a las ${new Date().toLocaleTimeString("es-CO")}</p>`;
    } catch {
      if (turno !== lectura) return;
      boton.textContent = "Almacenamiento · sin actualizar";
      if (panel) panel.textContent = "No se pudo consultar el uso. Verifica la conexión, los permisos y la instalación de almacenamiento.sql.";
    }
  }

  async function optimizar() {
    if (comprimiendo) return info("Ya hay una compresión en curso.");
    if (!await confirmar("¿Reemplazar las fotos y documentos originales por versiones comprimidas? No se puede deshacer.", "Optimizar archivos", "Comprimir")) return;
    comprimiendo = true;
    const actual = sesion;
    const progreso = texto => { if (sesion === actual) info(texto); };
    const sb = window.ipucCtx.supabase, btn = $("fOpt");
    btn.disabled = true;
    let cambios = 0, ahorro = 0, fallos = 0;
    for (const [i, m] of todos.entries()) {
      progreso(`Revisando ${i + 1} de ${todos.length}. No cierres esta pantalla.`);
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
    comprimiendo = false;
    medir();
    progreso(`Listo: ${cambios} archivo(s) comprimidos, ${(ahorro / 1048576).toFixed(1)} MB liberados${fallos ? `, ${fallos} con error` : ""}.`);
  }

  async function guardar(m, cambios) {
    const sb = window.ipucCtx.supabase;
    if ("estado" in cambios || "family_role" in cambios) {
      const {error} = await sb.rpc("kabod_guardar",{p_id:m.id,p_datos:cambios});
      if (error) throw new Error(error.message);
      Object.assign(m,cambios);
      return;
    }
    const r = await sb.from("members").update(cambios).eq("id", m.id).select().single();
    if (r.error) throw new Error("No tienes permiso para editar a " + nom(m) + " o no hay conexión.");
    Object.assign(m, r.data);
  }

  function ficha(m) {
    if (!sel) {
      const buscador = [...$("fBody").childNodes], y = $("fPan").scrollTop;
      paso(() => {
        sel = null; info("");
        $("fBody").replaceChildren(...buscador);
        repintar?.(); $("fPan").scrollTop = y;
      });
    }
    sel = m; info("");
    $("fBody").innerHTML = `<h2>${TIT[pant]}</h2><h3>${esc(nom(m))}</h3><div id="fCont"></div>`;
    const c = $("fCont");
    const hacer = async (fn, agregar = false) => {
      if (c.inert) return;
      c.inert = true;
      try {
        info("Guardando…"); await fn();
        if (!c.isConnected) return;
        if (agregar && $("fAdd")) history.back();
        ficha(m); info("Guardado.");
      } catch (e) { if (c.isConnected) info(e.message); }
      finally { c.inert = false; }
    };
    const roles = v => `<option value="">Selecciona un rol</option>` +
      (v && !ROLES.includes(v) ? `<option selected disabled value="${esc(v)}">Rol anterior · Elige uno más preciso</option>` : "") + opts(ROLES, v);
    if (pant === "estado" || pant === "inactivos") {
      const estado = m.estado || "Sin clasificar";
      c.innerHTML = `<p><b>Estado actual · ${esc(estado)}</b>${m.estado_fecha ? " desde el "+largo(m.estado_fecha) : ""}
        <br>${esc(m.estado_nota)} ${esc(m.estado_destino)}</p>
        ${m.phone ? '<p>Teléfono · '+esc(m.phone)+'</p>' : ""}
        <div id="fHist"></div><button id="fVer">Ver historial de estados</button>
        <h3>Cambiar estado</h3>
        <label>Nuevo estado<select id="fEst"><option value="">Selecciona un estado</option>${opts(ESTADOS.filter(e=>e!==estado))}</select></label>
        <p id="fAyuda"></p>
        <label>Fecha del cambio<input type="date" id="fFecha" min="${esc(m.estado_fecha||"")}" max="${hoy()}" value="${hoy()}"></label>
        <label>Motivo del cambio<textarea rows="2" maxlength="600" id="fNota"></textarea></label>
        <label hidden id="fLugar">Congregación de destino<input id="fDestino" maxlength="160"></label>
        <button class="p" id="fSave">Guardar cambio</button>`;
      const ver=$("fVer"), historial=$("fHist");
      let antes=null;
      ver.onclick=async()=>{
        ver.disabled=true;
        const {data,error}=await window.ipucCtx.supabase.rpc("kabod_historia",{p_id:m.id,p_antes:antes});
        ver.disabled=false;
        if (!ver.isConnected) return;
        if(error) return info(error.message);
        historial.insertAdjacentHTML("beforeend",data.map(x=>`<p><b>${largo(x.fecha)}</b><br>${esc(x.anterior)} → ${esc(x.nuevo)}<br>${esc(x.motivo)} ${esc(x.destino)}</p>`).join("") ||
          (antes ? "" : "<p>Aún no hay cambios registrados.</p>"));
        antes=data.at(-1)?.id;
        ver.hidden=data.length<20;
        ver.textContent="Ver cambios anteriores";
      };
      $("fEst").onchange=()=>{
        $("fLugar").hidden=$("fEst").value!=="trasladado";
        $("fAyuda").textContent=guia[$("fEst").value]||"";
      };
      $("fSave").onclick=()=>hacer(async()=>{
        const estado=$("fEst").value, fecha=$("fFecha").value, motivo=$("fNota").value.trim();
        const destino=estado==="trasladado"?$("fDestino").value.trim():null;
        if(!estado || !fecha || !$("fFecha").checkValidity() || !motivo || destino==="") throw Error("Selecciona el nuevo estado, indica una fecha válida y completa el motivo y el destino si corresponde.");
        const {error}=await window.ipucCtx.supabase.rpc("kabod_estado",{p_id:m.id,p_anterior:m.estado,p_estado:estado,p_fecha:fecha,p_motivo:motivo,p_destino:destino});
        if(error) throw Error(error.message);
        Object.assign(m,{estado,estado_fecha:fecha,estado_nota:motivo,estado_destino:destino});
        window.dispatchEvent(new CustomEvent("kabodEstado",{detail:m}));
      });
    } else if (pant === "familia") {
      const fam = m.family_id ? [m, ...todos.filter((x) => x.family_id === m.family_id && x.id !== m.id)] : [m];
      c.innerHTML = `<p>Elige un rol principal para cada integrante del hogar. Los cambios se guardan al seleccionar un rol.</p>` +
        fam.map((x) => `<label>Rol de ${esc(nom(x))} en el hogar<select data-rol="${x.id}">${roles(x.family_role)}</select></label>`).join("") +
        `<h3>Agregar un familiar</h3><div id="fBus"></div><div id="fNuevo"></div>${m.family_id ? `<button id="fDel">Sacar a ${esc(m.first_names)} de esta familia</button>` : ""}`;
      c.querySelectorAll("[data-rol]").forEach((s) => s.onchange = () => hacer(() => guardar(todos.find((x) => String(x.id) === s.dataset.rol), { family_role: s.value || null })));
      buscador($("fBus"), todos.filter((x) => !fam.includes(x)), (x) => {
        const bus = $("fBus"), nuevo = $("fNuevo"), y = $("fPan").scrollTop;
        bus.hidden = true;
        paso(() => {
          if (!nuevo.isConnected) return;
          nuevo.replaceChildren(); bus.hidden = false; info("");
          $("fPan").scrollTop = y;
        });
        $("fNuevo").innerHTML = `<label>Rol de ${esc(nom(x))} en el hogar<select id="fFamRol">${roles()}</select></label><button class="p" id="fAdd">Agregar a la familia</button>`;
        $("fAdd").onclick = () => hacer(async () => {
          const rol = $("fFamRol").value;
          if (!rol) throw new Error("Elige qué es en el hogar.");
          if (x.family_id && m.family_id) throw new Error("Esa persona ya está en otra familia. Sácala primero.");
          const {data,error} = await window.ipucCtx.supabase.rpc("kabod_guardar",{
            p_id:m.id,p_familiar:x.id,p_datos:{family_role:rol}
          });
          if (error) throw new Error(error.message);
          m.family_id = x.family_id = data;
          x.family_role = rol;
        }, true);
        $("fNuevo").scrollIntoView({ block: "center" });
      });
      if ($("fDel")) $("fDel").onclick = async () => {
        if (await confirmar(`¿Sacar a ${nom(m)} de esta familia? Su ficha seguirá registrada.`, "Quitar familiar", "Quitar"))
          hacer(() => guardar(m, { family_id: null, family_role: null }));
      };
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
    const {data:reactivados,error}=await window.ipucCtx.supabase.rpc("kabod_reactivaciones",{p_mes:mes+"-01"});
    if(error) throw Error(error.message);
    const d = await pdf(), act = todos.filter((m) => m.estado === "activo");
    const edad = (m) => window.ipucEdad(m.birth_date) ?? m.age;
    const rango = (a, b) => (m) => { const e = edad(m); return e !== null && e !== "" && e >= a && e <= b; };
    const n = (f, l = act) => l.filter(f).length;
    const nuevos = todos.filter((m) => new Date(m.created_at).toLocaleDateString("en-CA").startsWith(mes));
    let y = escribir(d, "Informe de membresía", 25, 18);
    y = escribir(d, `${iglesia().nombre || ""}\nMes: ${mes}. Generado el ${largo(hoy())}.`, y + 2);
    const bloque = (t, filas) => { y = escribir(d, t, y + 6, 14); filas.forEach(([k, v]) => y = escribir(d, `${k}: ${v}`, y + 1)); };
    bloque("Estado", [["Total registrados", todos.length], ...ESTADOS.map((e) => [e[0].toUpperCase() + e.slice(1), n((m) => m.estado === e, todos)])]);
    bloque("Seguimiento del mes", [["Miembros reactivados (inactivo a activo)",reactivados]]);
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
      traslado: `Por medio de la presente informamos que ${quien}, miembro de nuestra congregación, se traslada a ${m.estado_destino || m.estado_nota || "________"}. Lo recomendamos para que sea recibido como hermano en la fe.`,
      bautismo: `Se certifica que ${quien}, fue bautizado(a) en el nombre de Jesús el ${largo(m.baptism_date)}${m.event_place ? " en " + m.event_place : ""}${m.officiant_pastor ? ", oficiado por " + m.officiant_pastor : ""}.`,
    }[tipo] + "\n\nSe expide a solicitud del interesado.";
    const editor = $("fDoc"), tipoCarta = $("fTipo"), preparar = $("fCarta");
    tipoCarta.hidden = preparar.hidden = true;
    paso(() => {
      editor.replaceChildren(); tipoCarta.hidden = preparar.hidden = false;
      info("");
    });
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
        if (!await permitido("cartas")) return;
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
    ["estado", "inactivos", "familia", "cartas", "informe"].forEach(poner);
  })();

  const guia={
    activo:"Se congrega regularmente y cuenta en las estadísticas de miembros activos.",
    inactivo:"Requiere seguimiento pastoral. Sigue en cumpleaños y queda fuera del conteo de activos.",
    trasladado:"Pertenece a otra congregación. Se conserva la ficha y se excluye de cumpleaños y del conteo de activos.",
    fallecido:"Se conserva su ficha histórica y se excluye de cumpleaños y del conteo de activos."
  };
  let repintar, vencimiento, limiteLocal=0;
  function expirar(){
    if (!pasos.length || !limiteLocal || Date.now()<limiteLocal) return;
    $("fBody").innerHTML="<h2>Permiso vencido</h2><p>Solicita una nueva autorización al superadministrador.</p>";
    info(""); todos=[]; sel=null; repintar=null;
    pasos.fill(()=>{},1);
    $("fBack").onclick=()=>history.go(-pasos.length);
  }
  document.addEventListener("visibilitychange",expirar);
  async function permitido(k) {
    const inicio=Date.now();
    const {data,error}=await window.ipucCtx.supabase.rpc("kabod_plazo",{p_opcion:k==="inactivos"?"estado":k});
    if(error || !Number.isFinite(data)) {
      info("No se pudo verificar tu autorización. Revisa la conexión y vuelve a intentarlo.");
      return false;
    }
    if(data===-1 || data>0) {
      if (pasos.length && pant===k) {
        clearTimeout(vencimiento);
        limiteLocal=data>0?inicio+data:0;
        if(limiteLocal) vencimiento=setTimeout(expirar,Math.max(0,limiteLocal-Date.now()));
      }
      return true;
    }
    info("Tu cuenta no tiene autorización vigente para «"+TIT[k]+"». Solicita al superadministrador el permiso de "+TIT[k==="inactivos"?"estado":k]+" y vuelve a intentarlo.");
    return false;
  }
  window.kMedir = medir;
  window.kHerramienta = k => { if (["uso","optimizar"].includes(k)) abrir(k); };
  setInterval(()=>{if (!document.hidden && $("aPan")?.style.display==="block") medir();},300000);
})();
