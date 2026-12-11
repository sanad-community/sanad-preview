/*
  SANAD admin page, stage 1: meetups, each university's meetup defaults, and (for admins) organisers.

  Security does NOT rely on this file: the database's access rules (supabase/2026-12-admin-meetups.sql)
  decide who may read or change what. This page only shows people what they're allowed to do.
  Every value from the database is escaped before it's put on the page.
*/
(() => {
  "use strict";
  // never work inside someone else's frame (a <meta> CSP can't forbid framing)
  if (window.top !== window.self) { document.body.innerHTML = ""; throw new Error("framed"); }
  const SUPABASE_URL = "https://mcsykbnppqvstavcrrzd.supabase.co";
  const SUPABASE_KEY = "sb_publishable__mkK7bbpu4SJ5B1R8_tRig_SVBFyhir"; // public by design; the access rules protect the data
  const SITE = "https://sanad-community.github.io";
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const app = document.getElementById("app");

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" }); // YYYY-MM-DD, Israel time
  const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "meetup";
  const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
  const dateAr = (d, opts = { weekday: "long", day: "numeric", month: "long", year: "numeric" }) =>
    new Date(d + "T12:00:00").toLocaleDateString("ar-PS-u-nu-latn", opts);
  const money = (p) => { p = String(p || "").trim(); return !p ? "" : /[^\d.,\s]/.test(p) ? p : p + " ₪"; };

  const MODES = { default: "حسب إعدادات الجامعة", "in-person": "حضوري", online: "عبر Zoom فقط", hybrid: "حضوري وعبر Zoom" };
  const FOOD_MODES = { default: "حسب إعدادات الجامعة", none: "بدون طعام", single: "وجبة واحدة: نعم أو لا", choices: "عدّة خيارات، لكلٍّ سعره" };

  const S = { user: null, admin: false, unis: [], communities: [], meetups: [], defaults: [], organisers: [], regs: [], tab: "upcoming", uniFilter: "" };

  // ---------------------------------------------------------------------------
  // small helpers
  // ---------------------------------------------------------------------------
  let toastTimer;
  function toast(msg, bad) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.className = "toast" + (bad ? " bad" : "");
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, bad ? 7000 : 3500);
  }
  // database errors in plain Arabic
  function errText(error) {
    const m = (error && (error.message || "")) + " " + ((error && error.code) || "");
    if (/23505|duplicate/i.test(m)) return "يوجد لقاء آخر لنفس الجامعة في نفس التاريخ.";
    if (/42501|row-level security|permission/i.test(m)) return "ليس لديك صلاحية لهذه الجامعة.";
    if (/too many messages/i.test(m)) return "وصلتم إلى 3 رسائل لهذا اللقاء اليوم. حاولوا غدًا.";
    if (/more than a week ago/i.test(m)) return "لا يمكن مراسلة مسجّلي لقاء مضى عليه أكثر من أسبوع.";
    if (/code of a meetup cannot change/i.test(m)) return "رابط التسجيل للّقاء ثابت ولا يتغيّر.";
    if (/23514|check constraint/i.test(m)) return "أحد الحقول غير صالح (مثلًا الساعة بصيغة 18:00، ورابط الدفع يبدأ بـ https://).";
    if (/JWT|expired|session/i.test(m)) return "انتهت الجلسة. سجّلوا الدخول من جديد.";
    if (/fetch|network/i.test(m)) return "لا يوجد اتصال. حاولوا مرة أخرى.";
    return "حدث خطأ: " + (error && error.message ? error.message : "غير معروف");
  }
  const community = (u) => S.communities.find((c) => c.name && c.name.ar === u);
  const shortName = (u) => { const c = community(u); return (c && c.short && c.short.ar) || u; };
  const meetupLink = (m) => { const c = community(m.university); return `${SITE}/meetup.html?m=${m.code || `${m.date}-${slug(c && ((c.short && c.short.en) || (c.name && c.name.en)))}`}`; };
  const canEdit = (u) => S.admin || S.unis.includes(u);
  // universities this person may pick (admins: all known ones)
  function allowedUnis() {
    if (!S.admin) return S.unis.slice();
    const set = new Set(S.communities.map((c) => c.name.ar));
    S.defaults.forEach((d) => set.add(d.university));
    S.meetups.forEach((m) => set.add(m.university));
    return [...set];
  }
  // a meetup's code = the end of its registration link: date + university (e.g. 2027-01-14-technion), unique
  function makeCode(row, ownId) {
    const c = community(row.university);
    const base = `${row.date}-${slug(c && ((c.short && c.short.en) || (c.name && c.name.en)))}`;
    let code = base, n = 2;
    while (S.meetups.some((x) => x.code === code && x.id !== ownId)) code = `${base}-${n++}`;
    return code;
  }
  // every row of a query, 1000 at a time (the database answers at most 1000 rows per request)
  async function allRows(make) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await make().range(from, from + 999);
      if (error) return { data: null, error };
      out.push(...(data || []));
      if (!data || data.length < 1000) return { data: out, error: null };
    }
  }
  const defaultsOf = (u) => S.defaults.find((d) => d.university === u) || {};
  const L = (o) => (o && (o.ar || o.en || o.he)) || "";

  // ---------------------------------------------------------------------------
  // sign in: email -> 6-digit code
  // ---------------------------------------------------------------------------
  function drawSignIn(email) {
    document.getElementById("who").innerHTML = "";
    app.innerHTML = `
      <section class="card narrow">
        <h1>الدخول إلى إدارة سند</h1>
        <p class="muted">لمنسّقي سند ومنظّمي اللقاءات. نرسل إلى بريدكم رمزًا من 6 أرقام.</p>
        <form id="fEmail" ${email ? "hidden" : ""}>
          <label for="inEmail">البريد الإلكتروني</label>
          <input id="inEmail" type="email" dir="ltr" autocomplete="email" required>
          <button class="btn" type="submit">أرسلوا لي رمزًا</button>
          <p class="err" aria-live="polite"></p>
        </form>
        <form id="fCode" ${email ? "" : "hidden"}>
          <p>أرسلنا رمزًا إلى <strong dir="ltr">${esc(email)}</strong></p>
          <label for="inCode">الرمز</label>
          <input id="inCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10" dir="ltr" required>
          <button class="btn" type="submit">دخول</button>
          <p class="err" aria-live="polite"></p>
          <p class="small"><button type="button" class="link" id="bResend">إرسال الرمز من جديد</button> · <button type="button" class="link" id="bOther">بريد آخر</button></p>
        </form>
      </section>`;
    const send = async (addr, err) => {
      const { error } = await sb.auth.signInWithOtp({ email: addr, options: { shouldCreateUser: true } });
      if (error) { err.textContent = /rate|seconds/i.test(error.message) ? "انتظروا دقيقة قبل طلب رمز جديد." : errText(error); return false; }
      return true;
    };
    document.getElementById("fEmail").addEventListener("submit", async (e) => {
      e.preventDefault();
      const addr = document.getElementById("inEmail").value.trim().toLowerCase();
      const err = e.target.querySelector(".err");
      if (!isEmail(addr)) { err.textContent = "اكتبوا بريدًا صحيحًا."; return; }
      e.target.querySelector("button").disabled = true;
      if (await send(addr, err)) drawSignIn(addr); else e.target.querySelector("button").disabled = false;
    });
    const fCode = document.getElementById("fCode");
    fCode.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = document.getElementById("inCode").value.replace(/\D/g, "");
      const err = fCode.querySelector(".err");
      fCode.querySelector("button[type=submit]").disabled = true;
      const { data, error } = await sb.auth.verifyOtp({ email, token, type: "email" });
      if (error) { err.textContent = "الرمز غير صحيح أو انتهت صلاحيته."; fCode.querySelector("button[type=submit]").disabled = false; return; }
      S.user = data.user;
      loadAll();
    });
    document.getElementById("bResend").addEventListener("click", () => send(email, fCode.querySelector(".err")).then((ok) => ok && toast("أرسلنا رمزًا جديدًا.")));
    document.getElementById("bOther").addEventListener("click", () => drawSignIn(""));
    if (email) document.getElementById("inCode").focus();
  }

  function drawWho() {
    document.getElementById("who").innerHTML = S.user
      ? `<span dir="ltr">${esc(S.user.email)}</span><span class="role">${S.admin ? "مدير/ة" : "منظّم/ة: " + esc(S.unis.map(shortName).join("، "))}</span><button class="link" id="bOut">خروج</button>`
      : "";
    const b = document.getElementById("bOut");
    if (b) b.addEventListener("click", async () => { await sb.auth.signOut(); S.user = null; drawSignIn(""); });
  }

  // ---------------------------------------------------------------------------
  // loading
  // ---------------------------------------------------------------------------
  async function loadAll() {
    app.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const [adm, unis, comm] = await Promise.all([
      sb.rpc("is_admin"),
      sb.rpc("my_universities"),
      fetch(SITE + "/data/communities.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({ communities: [] })),
    ]);
    if (adm.error && unis.error) { app.innerHTML = `<section class="card narrow"><p class="err">${esc(errText(adm.error))}</p></section>`; return; }
    S.admin = !!adm.data;
    S.unis = (unis.data || []).slice();
    S.communities = comm.communities || [];
    drawWho();
    if (!S.admin && !S.unis.length) {
      app.innerHTML = `<section class="card narrow"><h1>لا توجد صلاحيات بعد</h1>
        <p>دخلتم بالبريد <strong dir="ltr">${esc(S.user && S.user.email)}</strong>، لكنه غير مسجّل كمنظّم/ة لأي جامعة.</p>
        <p class="muted">اطلبوا من فريق سند إضافتكم، ثم ادخلوا من جديد.</p></section>`;
      return;
    }
    await refresh();
  }

  async function refresh() {
    const [m, d, o, r] = await Promise.all([
      sb.from("meetups").select("*").order("date"),
      sb.from("meetup_defaults").select("*").order("university"),
      S.admin ? sb.from("organisers").select("*").order("email") : Promise.resolve({ data: [] }),
      // only the counts' ingredients here; names etc. are loaded when a meetup's list is opened
      allRows(() => sb.from("registrations").select("id, meetup_id, attended, paid, amount, attendance, food, institution, level, created_at").order("created_at")),
    ]);
    const bad = m.error || d.error || o.error || r.error;
    if (bad) { app.innerHTML = `<section class="card narrow"><p class="err">${esc(errText(bad))}</p></section>`; return; }
    S.meetups = m.data || [];
    S.defaults = d.data || [];
    S.organisers = o.data || [];
    S.regs = r.data || [];
    draw();
  }

  // ---------------------------------------------------------------------------
  // main view: tabs
  // ---------------------------------------------------------------------------
  function draw() {
    const tabs = [["upcoming", "📅 اللقاءات القادمة"], ["past", "🗂️ اللقاءات السابقة"], ["defaults", "⚙️ إعدادات الجامعات"]];
    tabs.push(["numbers", "📊 الأرقام"]);
    if (S.admin) tabs.push(["members", "👤 الأعضاء"], ["organisers", "🔑 المنظّمون"]);
    const unis = allowedUnis();
    app.innerHTML = `
      <nav class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" class="tab${S.tab === k ? " on" : ""}" data-tab="${k}" aria-selected="${S.tab === k}">${l}</button>`).join("")}</nav>
      ${S.tab === "upcoming" || S.tab === "past" ? `
        <div class="bar">
          ${S.tab === "upcoming" ? `<button class="btn" id="bNew">+ لقاء جديد</button>` : "<span></span>"}
          ${unis.length > 1 ? `<select id="uniFilter" aria-label="تصفية حسب الجامعة"><option value="">كل الجامعات</option>${unis.map((u) => `<option value="${esc(u)}"${S.uniFilter === u ? " selected" : ""}>${esc(shortName(u))}</option>`).join("")}</select>` : ""}
        </div>
        <div id="list"></div>` : `<div id="list"></div>`}`;
    app.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => { S.tab = b.dataset.tab; draw(); }));
    const nb = document.getElementById("bNew");
    if (nb) nb.addEventListener("click", () => drawMeetupForm(null));
    const uf = document.getElementById("uniFilter");
    if (uf) uf.addEventListener("change", () => { S.uniFilter = uf.value; drawList(); });
    drawList();
  }

  function drawList() {
    const box = document.getElementById("list");
    if (S.tab === "defaults") return drawDefaults(box);
    if (S.tab === "numbers") return drawNumbers(box);
    if (S.tab === "members") return drawMembers(box);
    if (S.tab === "organisers") return drawOrganisers(box);
    const past = S.tab === "past", t = today();
    const list = S.meetups
      .filter((m) => (past ? m.date < t : m.date >= t))
      .filter((m) => !S.uniFilter || m.university === S.uniFilter)
      .sort((a, b) => (past ? -1 : 1) * (a.date + (a.start_time || "")).localeCompare(b.date + (b.start_time || "")));
    if (!list.length) { box.innerHTML = `<p class="muted empty">${past ? "لا توجد لقاءات سابقة." : "لا توجد لقاءات قادمة. أضيفوا لقاءً جديدًا."}</p>`; return; }
    box.innerHTML = list.map((m) => meetupCard(m, past)).join("");
    box.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", () => {
      const m = S.meetups.find((x) => x.id === b.dataset.id);
      if (!m) return;
      if (b.dataset.act === "edit") drawMeetupForm(m);
      if (b.dataset.act === "copy") drawMeetupForm(m, true);
      if (b.dataset.act === "del") deleteMeetup(m);
      if (b.dataset.act === "people") drawPeople(m);
    }));
  }

  function meetupCard(m, past) {
    const d = defaultsOf(m.university);
    const mode = m.mode !== "default" ? m.mode : d.mode || "in-person";
    const fm = m.food_mode !== "default" ? m.food_mode : d.food_mode || ((m.food || []).length ? "choices" : "none");
    const food = (m.food && m.food.length ? m.food : d.food) || [];
    const chips = [
      MODES[mode],
      fm === "none" ? "بدون طعام" : food.map((x) => L(x) + (x.price ? ` (${money(x.price)})` : "")).join("، ") || FOOD_MODES[fm],
      m.price || d.price ? "رسوم " + money(m.price || d.price) : "",
      m.entry_permit || d.entry_permit ? "إذن دخول" : "",
      m.poll && m.poll.options && m.poll.options.length ? "تصويت" : "",
      !past && m.open === false ? "التسجيل مغلق" : "",
      !past && m.deadline ? "حتى " + dateAr(m.deadline, { day: "numeric", month: "long" }) : "",
    ].filter(Boolean);
    const time = [m.start_time || d.start_time, m.end_time || d.end_time].filter(Boolean).join("–");
    return `<article class="card meetup${past ? " past" : ""}">
      <div class="m-date"><strong>${esc(dateAr(m.date, { day: "numeric" }))}</strong><span>${esc(dateAr(m.date, { month: "short" }))}</span></div>
      <div class="m-body">
        <h3>${esc(L(m.title) || "لقاء سند المحلي – " + shortName(m.university))}</h3>
        <p class="muted">${esc([shortName(m.university), dateAr(m.date, { weekday: "long" }), time].filter(Boolean).join(" · "))}</p>
        <p class="chips">${chips.map((c) => `<span>${esc(c)}</span>`).join("")}</p>
      </div>
      <div class="m-acts">
        <button class="btn small" data-act="people" data-id="${esc(m.id)}">المسجّلون (${S.regs.filter((r) => r.meetup_id === m.id).length})</button>
        ${canEdit(m.university) ? `<button class="btn small ghost" data-act="edit" data-id="${esc(m.id)}">تعديل</button>` : ""}
        ${canEdit(m.university) ? `<button class="btn small ghost" data-act="copy" data-id="${esc(m.id)}">نسخ</button>` : ""}
        ${past ? "" : `<a class="btn small ghost" href="${esc(meetupLink(m))}" target="_blank" rel="noopener">صفحة التسجيل ↗</a>`}
        ${canEdit(m.university) ? `<button class="btn small danger" data-act="del" data-id="${esc(m.id)}">حذف</button>` : ""}
      </div>
    </article>`;
  }

  async function deleteMeetup(m) {
    const n = S.regs.filter((r) => r.meetup_id === m.id).length;
    if (!confirm(`حذف «${L(m.title) || "لقاء " + shortName(m.university)}» بتاريخ ${dateAr(m.date)}؟${n ? `\nسيُحذف معه ${n} تسجيلًا (الأسماء والهواتف).` : ""}\nلا يمكن التراجع.`)) return;
    const { error } = await sb.from("meetups").delete().eq("id", m.id);
    if (error) return toast(errText(error), true);
    toast("حُذف اللقاء.");
    refresh();
  }

  // ---------------------------------------------------------------------------
  // form building blocks
  // ---------------------------------------------------------------------------
  // a text in Arabic, with optional English / Hebrew boxes shown by the "translations" switch
  function langField(key, label, val, { area = false, hint = "", ph = "" } = {}) {
    const v = val || {};
    const box = (l) => {
      const dir = l === "en" ? "ltr" : "rtl";
      const attrs = `data-k="${key}.${l}" dir="${dir}" ${l === "ar" ? `placeholder="${esc(ph)}"` : ""} aria-label="${esc(label)} (${l})"`;
      return area ? `<textarea ${attrs} rows="3">${esc(v[l])}</textarea>` : `<input ${attrs} value="${esc(v[l])}">`;
    };
    return `<div class="f"><label>${label}</label>${hint ? `<p class="hint">${hint}</p>` : ""}${box("ar")}
      <div class="tr"><span>English</span>${box("en")}<span>עברית</span>${box("he")}</div></div>`;
  }
  const readLangs = (form, key) => {
    const o = {};
    ["ar", "en", "he"].forEach((l) => { const el = form.querySelector(`[data-k="${key}.${l}"]`); const v = el ? el.value.trim() : ""; if (v) o[l] = v; });
    return Object.keys(o).length ? o : null;
  };
  // repeatable rows (meals, poll options)
  function rowsField(key, rows, withPrice) {
    const row = (r = {}) => `<div class="row">
        <input data-f="ar" value="${esc(r.ar)}" placeholder="${withPrice ? "اسم الوجبة، مثلًا: بيتزا دومينوز" : "خيار"}" aria-label="الاسم">
        ${withPrice ? `<input data-f="price" class="price" value="${esc(r.price)}" inputmode="decimal" placeholder="السعر" aria-label="السعر ₪">` : ""}
        <button type="button" class="link danger" data-rm aria-label="حذف">✕</button>
        <div class="tr"><input data-f="en" dir="ltr" value="${esc(r.en)}" placeholder="English"><input data-f="he" value="${esc(r.he)}" placeholder="עברית"></div>
      </div>`;
    return `<div class="rows" data-rows="${key}">${(rows && rows.length ? rows : [{}]).map(row).join("")}</div>
      <button type="button" class="link" data-add="${key}">+ إضافة ${withPrice ? "وجبة" : "خيار"}</button>
      <template data-tpl="${key}">${row()}</template>`;
  }
  const readRows = (form, key, withPrice) => [...form.querySelectorAll(`[data-rows="${key}"] .row`)].map((r) => {
    const o = {};
    ["ar", "en", "he"].concat(withPrice ? ["price"] : []).forEach((f) => { const v = r.querySelector(`[data-f="${f}"]`).value.trim(); if (v) o[f] = f === "price" ? v.replace(/[^\d.]/g, "") || v : v; });
    return o;
  }).filter((o) => o.ar || o.en || o.he);
  function wireRows(form) {
    form.addEventListener("click", (e) => {
      const add = e.target.closest("[data-add]");
      if (add) { const k = add.dataset.add; form.querySelector(`[data-rows="${k}"]`).insertAdjacentHTML("beforeend", form.querySelector(`[data-tpl="${k}"]`).innerHTML); }
      const rm = e.target.closest("[data-rm]");
      if (rm) { const rows = rm.closest(".rows"); rm.closest(".row").remove(); if (!rows.children.length) rows.insertAdjacentHTML("beforeend", form.querySelector(`[data-tpl="${rows.dataset.rows}"]`).innerHTML); }
    });
  }
  const radios = (name, options, value) => `<div class="radios">${Object.entries(options).map(([v, l]) =>
    `<label class="radio"><input type="radio" name="${name}" value="${v}"${value === v ? " checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div>`;
  const hasTr = (...objs) => objs.some((o) => o && (o.en || o.he || (Array.isArray(o) && o.some((x) => x && (x.en || x.he)))));
  const trSwitch = (on) => `<label class="switch"><input type="checkbox" class="trOn"${on ? " checked" : ""}> إظهار حقول الترجمة (English / עברית). اختيارية: بدونها يظهر العربي.</label>`;
  function wireTr(form) {
    const sw = form.querySelector(".trOn");
    const set = () => form.classList.toggle("show-tr", sw.checked);
    sw.addEventListener("change", set); set();
  }

  // ---------------------------------------------------------------------------
  // meetup form (new / edit / copy)
  // ---------------------------------------------------------------------------
  async function drawMeetupForm(m, copy) {
    // the private links live in their own table (organisers and admins only); load them first
    let priv0 = null, hadPrivate = false;
    if (m && !copy) {
      const { data, error } = await sb.from("meetup_private").select("zoom_link, whatsapp_group").eq("meetup_id", m.id).maybeSingle();
      if (error) return toast(errText(error), true);
      priv0 = data; hadPrivate = !!data;
    }
    const unis = allowedUnis();
    const isNew = !m || copy;
    const v = m ? { ...m } : { university: S.uniFilter || (unis.length === 1 ? unis[0] : ""), mode: "default", food_mode: "default", food: [], open: true };
    if (copy) { v.date = ""; v.deadline = null; v.id = null; }
    const uniOptions = unis.includes(v.university) || !v.university ? unis : unis.concat([v.university]);
    app.innerHTML = `
      <p><button class="link" id="bBack">→ رجوع للقائمة</button></p>
      <form class="card form" id="fMeetup" novalidate>
        <h1>${copy ? "نسخ لقاء" : isNew ? "لقاء جديد" : "تعديل لقاء"}</h1>
        <p class="hint">يكفي غالبًا الجامعة والتاريخ والموضوع: الحقول الفارغة تُؤخذ من «إعدادات الجامعات».</p>
        ${trSwitch(hasTr(v.title, v.description, v.place, v.food_note, v.food))}

        <h2>📍 الأساسيات</h2>
        <div class="grid">
          <div class="f"><label for="inUni">الجامعة</label>
            <select id="inUni" required>${uniOptions.length > 1 || !uniOptions.length ? `<option value="">اختاروا…</option>` : ""}${uniOptions.map((u) => `<option value="${esc(u)}"${u === v.university ? " selected" : ""}>${esc(u)}</option>`).join("")}${S.admin ? `<option value="__other">مكان آخر…</option>` : ""}</select>
            <input id="inUniOther" placeholder="اسم المكان" hidden></div>
          <div class="f"><label for="inDate">التاريخ</label><input id="inDate" type="date" value="${esc(v.date || "")}" required>
            ${!isNew ? `<p class="hint">تغيير التاريخ يغيّر رابط التسجيل.</p>` : ""}</div>
          <div class="f"><label for="inStart">ساعة البدء</label><input id="inStart" type="time" value="${esc(v.start_time || "")}"><p class="hint" data-def="start_time"></p></div>
          <div class="f"><label for="inEnd">ساعة الانتهاء</label><input id="inEnd" type="time" value="${esc(v.end_time || "")}"><p class="hint" data-def="end_time"></p></div>
        </div>

        <h2>📝 المضمون</h2>
        ${langField("title", "موضوع اللقاء (اختياري)", v.title, { ph: "مثلًا: كيف نمسك بالجسيم الشبح؟", hint: "إن تُرك فارغًا: «لقاء سند المحلي – اسم الجامعة»" })}
        ${langField("description", "وصف (اختياري)", v.description, { area: true, ph: "مثلًا: ملخّص المحاضرة" })}

        <h2>💻 الحضور والمكان</h2>
        <div class="f"><label>حضوري أو Zoom</label>${radios("mode", MODES, v.mode || "default")}<p class="hint" data-def="mode"></p></div>
        ${langField("place", "المكان (اختياري)", v.place, { ph: "مثلًا: مبنى تاوب، قاعة 2، أو «القاعة تُحدَّد لاحقًا»" })}
        <p class="hint" data-def="place"></p>
        <label class="check"><input type="checkbox" id="inPermit"${v.entry_permit ? " checked" : ""}> يحتاج الضيوف إذن دخول</label>
        <p class="hint" data-def="entry_permit"></p>
        <div class="grid private">
          <div class="f"><label for="inZoom">🔒 رابط Zoom</label><input id="inZoom" type="url" dir="ltr" placeholder="https://"><p class="hint">يصل بالبريد فقط لمن يختار Zoom. لا يظهر في الموقع.</p></div>
          <div class="f"><label for="inGroup">🔒 رابط مجموعة واتساب للّقاء</label><input id="inGroup" type="url" dir="ltr" placeholder="https://chat.whatsapp.com/…"><p class="hint">يصل بالبريد لمن يحضر من مؤسسة أخرى (تعليمات الدخول والوصول). لا يظهر في الموقع.</p></div>
        </div>

        <h2>🍽️ الطعام</h2>
        <div class="f"><label>نوع سؤال الطعام</label>${radios("food_mode", FOOD_MODES, v.food_mode || "default")}<p class="hint" data-def="food"></p></div>
        <div class="f" id="mealsBox"><label>الوجبات وأسعارها (₪)</label><p class="hint">وجبة واحدة: اكتبوا وجبة واحدة. عدّة خيارات: سطر لكل خيار. «بدون طعام» يُضاف تلقائيًا.</p>${rowsField("food", v.food, true)}</div>
        ${langField("food_note", "ملاحظة عن الطعام (اختياري)", v.food_note, { ph: "مثلًا: العشاء في يوم اللقاء" })}

        <h2>💳 الدفع</h2>
        <div class="grid">
          <div class="f"><label for="inPrice">رسوم الدخول (اختياري)</label><input id="inPrice" inputmode="decimal" value="${esc(v.price || "")}" placeholder="مثلًا: 20"><p class="hint" data-def="price"></p></div>
          <div class="f"><label for="inPay">رابط الدفع (Bit / PayBox)</label><input id="inPay" type="url" dir="ltr" value="${esc(v.payment_link || "")}" placeholder="https://"><p class="hint" data-def="payment_link"></p></div>
        </div>
        <p class="hint">زر الدفع يصل فقط لمن عليه مبلغ: رسوم الدخول و/أو وجبة لها سعر.</p>

        <h2>🗳️ تصويت (اختياري)</h2>
        ${langField("pollq", "السؤال", v.poll && v.poll.question, { ph: "مثلًا: ماذا نأكل في اللقاء القادم؟" })}
        <div class="f"><label>الخيارات</label>${rowsField("poll", v.poll && v.poll.options, false)}</div>

        <h2>⏳ التسجيل</h2>
        <div class="grid">
          <div class="f"><label for="inDeadline">آخر موعد للتسجيل (اختياري)</label><input id="inDeadline" type="date" value="${esc(v.deadline || "")}"></div>
          <div class="f"><label>&nbsp;</label><label class="check"><input type="checkbox" id="inOpen"${v.open !== false ? " checked" : ""}> التسجيل مفتوح</label></div>
        </div>

        <div class="actions">
          <button class="btn" type="submit">حفظ</button>
          <button class="btn ghost" type="button" id="bCancel">إلغاء</button>
          <p class="err" aria-live="polite"></p>
        </div>
      </form>`;
    const form = document.getElementById("fMeetup");
    if (priv0) { document.getElementById("inZoom").value = priv0.zoom_link || ""; document.getElementById("inGroup").value = priv0.whatsapp_group || ""; }
    wireTr(form);
    wireRows(form);
    const back = () => { draw(); window.scrollTo(0, 0); };
    document.getElementById("bBack").addEventListener("click", back);
    document.getElementById("bCancel").addEventListener("click", back);
    const uniSel = document.getElementById("inUni"), uniOther = document.getElementById("inUniOther");
    const uni = () => (uniSel.value === "__other" ? uniOther.value.trim() : uniSel.value);
    const mealsBox = document.getElementById("mealsBox");
    const sync = () => {
      uniOther.hidden = uniSel.value !== "__other";
      const fm = (form.querySelector("[name=food_mode]:checked") || {}).value;
      mealsBox.hidden = !(fm === "single" || fm === "choices");
      showDefaults(form, defaultsOf(uni()));
    };
    form.addEventListener("change", sync);
    form.addEventListener("input", (e) => { if (e.target === uniOther) sync(); });
    sync();

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = form.querySelector(".actions .err");
      err.textContent = "";
      const fm = form.querySelector("[name=food_mode]:checked").value;
      const pollOptions = readRows(form, "poll", false);
      const row = {
        university: uni(),
        date: document.getElementById("inDate").value,
        start_time: document.getElementById("inStart").value || null,
        end_time: document.getElementById("inEnd").value || null,
        title: readLangs(form, "title"),
        description: readLangs(form, "description"),
        mode: form.querySelector("[name=mode]:checked").value,
        place: readLangs(form, "place"),
        entry_permit: document.getElementById("inPermit").checked,
        food_mode: fm,
        food: fm === "single" || fm === "choices" ? readRows(form, "food", true).slice(0, fm === "single" ? 1 : 12) : [],
        food_note: readLangs(form, "food_note"),
        price: document.getElementById("inPrice").value.trim().replace(/\s*₪$/, "") || null,
        payment_link: document.getElementById("inPay").value.trim() || null,
        poll: pollOptions.length ? { question: readLangs(form, "pollq") || { ar: "تصويت" }, options: pollOptions } : null,
        deadline: document.getElementById("inDeadline").value || null,
        open: document.getElementById("inOpen").checked,
      };
      // friendly checks (the database checks again)
      if (!row.university) return (err.textContent = "اختاروا الجامعة.");
      if (!canEdit(row.university)) return (err.textContent = "ليس لديك صلاحية لهذه الجامعة.");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date)) return (err.textContent = "اختاروا التاريخ.");
      if (row.payment_link && !/^https:\/\/[^\s<>"]+$/.test(row.payment_link)) return (err.textContent = "رابط الدفع يجب أن يبدأ بـ https://");
      const priv = { zoom_link: document.getElementById("inZoom").value.trim() || null, whatsapp_group: document.getElementById("inGroup").value.trim() || null };
      if ([priv.zoom_link, priv.whatsapp_group].some((u) => u && !/^https:\/\/[^\s<>"']+$/.test(u))) return (err.textContent = "روابط Zoom والواتساب يجب أن تبدأ بـ https://");
      // the registration link's code: kept once given (an old shared link keeps working), unique
      row.code = (!isNew && m.code) || makeCode(row, isNew ? null : m.id);
      if ((fm === "single" || fm === "choices") && !row.food.length) return (err.textContent = "اكتبوا وجبة واحدة على الأقل، أو اختاروا «بدون طعام».");
      if (row.deadline && row.deadline > row.date) return (err.textContent = "آخر موعد للتسجيل بعد تاريخ اللقاء.");
      const clash = S.meetups.find((x) => x.university === row.university && x.date === row.date && x.id !== (isNew ? null : m.id));
      if (clash) return (err.textContent = "يوجد لقاء آخر لنفس الجامعة في نفس التاريخ.");
      form.querySelector("button[type=submit]").disabled = true;
      const res = isNew
        ? await sb.from("meetups").insert(row).select().single()
        : await sb.from("meetups").update(row).eq("id", m.id).select().single();
      form.querySelector("button[type=submit]").disabled = false;
      if (res.error) return (err.textContent = errText(res.error));
      if (priv.zoom_link || priv.whatsapp_group || hadPrivate) {
        const pr = await sb.from("meetup_private").upsert({ meetup_id: res.data.id, ...priv }, { onConflict: "meetup_id" });
        if (pr.error) toast("حُفظ اللقاء، لكن لم تُحفظ الروابط الخاصة: " + errText(pr.error), true);
      }
      toast("حُفظ. يظهر في الموقع بعد النشر التلقائي خلال دقائق.");
      S.tab = res.data.date < today() ? "past" : "upcoming";
      await refresh();
      window.scrollTo(0, 0);
    });
  }

  // under each field: what the university's defaults would give when it's left empty
  function showDefaults(form, d) {
    const say = (k, text) => { const el = form.querySelector(`[data-def="${k}"]`); if (el) el.textContent = text ? "فارغ = من إعدادات الجامعة: " + text : ""; };
    say("start_time", d.start_time);
    say("end_time", d.end_time);
    say("mode", d.mode ? MODES[d.mode] : "حضوري");
    say("place", L(d.place));
    say("entry_permit", d.entry_permit ? "يحتاج إذن دخول" : "");
    say("food", d.food_mode ? FOOD_MODES[d.food_mode] + ((d.food || []).length ? ": " + d.food.map((x) => L(x) + (x.price ? ` (${money(x.price)})` : "")).join("، ") : "") : "بدون طعام");
    say("price", money(d.price));
    say("payment_link", d.payment_link);
  }

  // ---------------------------------------------------------------------------
  // each university's defaults
  // ---------------------------------------------------------------------------
  function drawDefaults(box) {
    const unis = allowedUnis();
    box.innerHTML = `<p class="hint intro">لكل جامعة القيم المعتادة للقاءاتها. كل لقاء يأخذها لأي حقل يُترك فارغًا فيه، وما يُكتب في اللقاء نفسه يتقدّم عليها.</p>
      ${unis.map((u) => defaultsCard(u)).join("")}
      ${S.admin ? `<form class="card add" id="fAddUni"><label for="inNewUni">إضافة إعدادات لمكان آخر</label><div class="inline"><input id="inNewUni" placeholder="اسم الجامعة أو المكان"><button class="btn small" type="submit">إضافة</button></div></form>` : ""}`;
    box.querySelectorAll("form[data-uni]").forEach((form) => {
      wireTr(form); wireRows(form);
      const mealsBox = form.querySelector(".mealsBox");
      const sync = () => { const fm = form.querySelector("[name=d_food_mode]:checked").value; mealsBox.hidden = !(fm === "single" || fm === "choices"); };
      form.addEventListener("change", sync); sync();
      form.addEventListener("submit", (e) => saveDefaults(e, form));
    });
    const add = document.getElementById("fAddUni");
    if (add) add.addEventListener("submit", async (e) => {
      e.preventDefault();
      const u = document.getElementById("inNewUni").value.trim();
      if (u.length < 2) return;
      const { error } = await sb.from("meetup_defaults").insert({ university: u });
      if (error) return toast(errText(error), true);
      toast("أُضيف."); refresh();
    });
  }

  function defaultsCard(u) {
    const d = defaultsOf(u);
    const fm = d.food_mode || "none";
    return `<form class="card form defaults" data-uni="${esc(u)}" novalidate>
      <h2>${esc(u)}</h2>
      ${trSwitch(hasTr(d.place, d.food_note, d.food))}
      <div class="grid">
        <div class="f"><label>ساعة البدء المعتادة</label><input data-x="start_time" type="time" value="${esc(d.start_time || "")}"></div>
        <div class="f"><label>ساعة الانتهاء المعتادة</label><input data-x="end_time" type="time" value="${esc(d.end_time || "")}"></div>
      </div>
      <div class="f"><label>حضوري أو Zoom</label>${radios("d_mode", { "in-person": MODES["in-person"], online: MODES.online, hybrid: MODES.hybrid }, d.mode || "in-person")}</div>
      ${langField("place", "المكان المعتاد (اختياري)", d.place)}
      <label class="check"><input type="checkbox" data-x="entry_permit"${d.entry_permit ? " checked" : ""}> يحتاج الضيوف إذن دخول</label>
      <div class="f"><label>نوع سؤال الطعام</label>${radios("d_food_mode", { none: FOOD_MODES.none, single: FOOD_MODES.single, choices: FOOD_MODES.choices }, fm)}</div>
      <div class="f mealsBox"><label>الوجبات وأسعارها (₪)</label>${rowsField("food", d.food, true)}</div>
      ${langField("food_note", "ملاحظة عن الطعام (اختياري)", d.food_note)}
      <div class="grid">
        <div class="f"><label>رسوم الدخول (اختياري)</label><input data-x="price" inputmode="decimal" value="${esc(d.price || "")}" placeholder="مثلًا: 20"></div>
        <div class="f"><label>رابط الدفع (Bit / PayBox)</label><input data-x="payment_link" type="url" dir="ltr" value="${esc(d.payment_link || "")}" placeholder="https://"></div>
      </div>
      <div class="actions"><button class="btn" type="submit">حفظ إعدادات ${esc(shortName(u))}</button><p class="err" aria-live="polite"></p></div>
    </form>`;
  }

  async function saveDefaults(e, form) {
    e.preventDefault();
    const err = form.querySelector(".actions .err");
    err.textContent = "";
    const x = (k) => form.querySelector(`[data-x="${k}"]`);
    const fm = form.querySelector("[name=d_food_mode]:checked").value;
    const row = {
      university: form.dataset.uni,
      start_time: x("start_time").value || null,
      end_time: x("end_time").value || null,
      mode: form.querySelector("[name=d_mode]:checked").value,
      place: readLangs(form, "place"),
      entry_permit: x("entry_permit").checked,
      food_mode: fm,
      food: fm === "none" ? [] : readRows(form, "food", true).slice(0, fm === "single" ? 1 : 12),
      food_note: readLangs(form, "food_note"),
      price: x("price").value.trim().replace(/\s*₪$/, "") || null,
      payment_link: x("payment_link").value.trim() || null,
    };
    if (row.payment_link && !/^https:\/\/[^\s<>"]+$/.test(row.payment_link)) return (err.textContent = "رابط الدفع يجب أن يبدأ بـ https://");
    if (fm !== "none" && !row.food.length) return (err.textContent = "اكتبوا وجبة واحدة على الأقل، أو اختاروا «بدون طعام».");
    const btn = form.querySelector("button[type=submit]");
    btn.disabled = true;
    const { error } = await sb.from("meetup_defaults").upsert(row, { onConflict: "university" });
    btn.disabled = false;
    if (error) return (err.textContent = errText(error));
    toast("حُفظت إعدادات " + shortName(row.university) + ".");
    const { data } = await sb.from("meetup_defaults").select("*").order("university");
    if (data) S.defaults = data;
  }

  // ---------------------------------------------------------------------------
  // organisers (admins only; the database refuses anyone else anyway)
  // ---------------------------------------------------------------------------
  function drawOrganisers(box) {
    const unis = S.communities.map((c) => c.name.ar);
    const uniChecks = (sel) => unis.map((u) => `<label class="check inline-check"><input type="checkbox" value="${esc(u)}"${(sel || []).includes(u) ? " checked" : ""}> ${esc(shortName(u))}</label>`).join("");
    box.innerHTML = `<p class="hint intro">المنظّم/ة يدخل بهذا البريد، ويرى ويعدّل لقاءات الجامعات المؤشَّرة وإعداداتها فقط. المديرون يُضافون من Supabase فقط.</p>
      ${S.organisers.map((o) => `<form class="card org" data-email="${esc(o.email)}">
        <p><strong dir="ltr">${esc(o.email)}</strong>${o.name ? " · " + esc(o.name) : ""}</p>
        <div class="checks">${uniChecks(o.universities)}</div>
        <div class="actions"><button class="btn small" type="submit">حفظ</button><button class="btn small danger" type="button" data-del>إزالة</button></div>
      </form>`).join("") || `<p class="muted empty">لا يوجد منظّمون بعد.</p>`}
      <form class="card org" id="fNewOrg">
        <h2>إضافة منظّم/ة</h2>
        <div class="grid">
          <div class="f"><label for="inOrgEmail">البريد الإلكتروني</label><input id="inOrgEmail" type="email" dir="ltr" required></div>
          <div class="f"><label for="inOrgName">الاسم (اختياري)</label><input id="inOrgName" maxlength="80"></div>
        </div>
        <div class="checks">${uniChecks([])}</div>
        <div class="actions"><button class="btn" type="submit">إضافة</button><p class="err" aria-live="polite"></p></div>
      </form>`;
    const picked = (form) => [...form.querySelectorAll(".checks input:checked")].map((i) => i.value);
    box.querySelectorAll("form[data-email]").forEach((form) => {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const { error } = await sb.from("organisers").update({ universities: picked(form) }).eq("email", form.dataset.email);
        if (error) return toast(errText(error), true);
        toast("حُفظ."); refresh();
      });
      form.querySelector("[data-del]").addEventListener("click", async () => {
        if (!confirm("إزالة " + form.dataset.email + " من المنظّمين؟")) return;
        const { error } = await sb.from("organisers").delete().eq("email", form.dataset.email);
        if (error) return toast(errText(error), true);
        toast("أُزيل."); refresh();
      });
    });
    const nf = document.getElementById("fNewOrg");
    nf.addEventListener("submit", async (e) => {
      e.preventDefault();
      const err = nf.querySelector(".err");
      const email = document.getElementById("inOrgEmail").value.trim().toLowerCase();
      if (!isEmail(email)) return (err.textContent = "اكتبوا بريدًا صحيحًا.");
      if (!picked(nf).length) return (err.textContent = "اختاروا جامعة واحدة على الأقل.");
      const { error } = await sb.from("organisers").insert({ email, name: document.getElementById("inOrgName").value.trim() || null, universities: picked(nf) });
      if (error) return (err.textContent = /23505|duplicate/i.test(error.message + error.code) ? "هذا البريد مضاف من قبل." : errText(error));
      toast("أُضيف. يمكنه/ا الدخول الآن بهذا البريد."); refresh();
    });
  }

  // ---------------------------------------------------------------------------
  // shared bits for people lists
  // ---------------------------------------------------------------------------
  // 050-123 4567 -> 972501234567 ; +44 7700 900123 -> 447700900123 (for wa.me links)
  function waNumber(phone) {
    let d = String(phone || "").replace(/[^\d+]/g, "");
    if (d.startsWith("+")) d = d.slice(1);
    else if (d.startsWith("00")) d = d.slice(2);
    else if (d.startsWith("0")) d = "972" + d.slice(1);
    else if (/^5\d{8}$/.test(d)) d = "972" + d;
    d = d.replace(/\D/g, "");
    return d.length >= 9 && d.length <= 15 ? d : "";
  }
  const waLink = (phone) => { const n = waNumber(phone); return n ? `<a class="wa" href="https://wa.me/${n}" target="_blank" rel="noopener" title="واتساب">💬</a>` : ""; };
  const mailLink = (email) => {
    const e = String(email || "").trim();
    if (!isEmail(e) || /[?&#%,;:/\\\s<>"']/.test(e)) return "";
    const at = e.lastIndexOf("@");
    return `<a href="mailto:${esc(encodeURIComponent(e.slice(0, at)) + "@" + e.slice(at + 1))}" title="${esc(e)}">✉️</a>`;
  };
  const dt = (d) => new Date(d).toLocaleDateString("ar-PS-u-nu-latn", { day: "numeric", month: "short", year: "2-digit" });
  const yn = (v) => (v === true ? "نعم" : v === false ? "لا" : "");
  // Excel-friendly CSV (UTF-8 with BOM); cells that start like a formula are made plain text
  function downloadCsv(name, header, rows) {
    const cell = (v) => {
      let t = v == null ? "" : String(v);
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const csv = "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = name.replace(/[\\/:*?"<>|]+/g, "-") + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  // counts -> horizontal bars
  function bars(title, counts, opts = {}) {
    const entries = Object.entries(counts).filter(([k]) => k && k !== "undefined").sort((a, b) => (opts.keepOrder ? 0 : b[1] - a[1])).slice(0, opts.top || 50);
    const max = Math.max(1, ...entries.map((e) => e[1]));
    return `<section class="card stat"><h3>${esc(title)}</h3>${entries.length ? entries.map(([k, v]) => `
      <div class="bar-row"><span class="bar-k">${esc(k)}</span><span class="bar-track"><span class="bar-fill" data-w="${Math.round((v / max) * 100)}"></span></span><span class="bar-v">${v}</span></div>`).join("") : `<p class="muted">لا توجد بيانات بعد.</p>`}</section>`;
  }
  // bar widths are set from code: the page's security policy doesn't allow inline styles
  const fillBars = (root) => root.querySelectorAll(".bar-fill[data-w]").forEach((b) => { b.style.width = b.dataset.w + "%"; });
  const countBy = (list, f) => list.reduce((o, x) => { const k = f(x); if (k) o[k] = (o[k] || 0) + 1; return o; }, {});
  const kpi = (label, value, sub) => `<div class="kpi"><strong>${esc(value)}</strong><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;

  // ---------------------------------------------------------------------------
  // one meetup's registrations
  // ---------------------------------------------------------------------------
  async function drawPeople(m) {
    app.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const [r, msgs] = await Promise.all([
      sb.from("registrations").select("*").eq("meetup_id", m.id).order("created_at"),
      sb.from("meetup_messages").select("id, subject, body, status, created_at, sent_at, sent_count").eq("meetup_id", m.id).order("created_at", { ascending: false }),
    ]);
    if (r.error) { app.innerHTML = `<section class="card narrow"><p class="err">${esc(errText(r.error))}</p></section>`; return; }
    const people = r.data || [];
    const editable = canEdit(m.university);
    const title = L(m.title) || "لقاء سند المحلي – " + shortName(m.university);
    const zoom = people.filter((p) => /zoom/i.test(p.attendance || "")).length;
    const permit = people.filter((p) => /إذن/.test(p.attendance || "")).length;
    const owe = people.filter((p) => Number(p.amount) > 0);
    const due = owe.reduce((s, p) => s + Number(p.amount), 0), paid = owe.filter((p) => p.paid).reduce((s, p) => s + Number(p.amount), 0);
    const polls = {};
    people.forEach((p) => String(p.poll || "").split("|").map((x) => x.trim()).filter(Boolean).forEach((x) => { polls[x] = (polls[x] || 0) + 1; }));
    const status = { pending: "بانتظار الإرسال", sending: "قيد الإرسال", sent: "أُرسلت", failed: "فشل الإرسال" };
    app.innerHTML = `
      <p><button class="link" id="bBack">→ رجوع للقائمة</button></p>
      <section class="card">
        <h1>${esc(title)}</h1>
        <p class="muted">${esc([shortName(m.university), dateAr(m.date)].join(" · "))}</p>
        <div class="kpis">
          ${kpi("مسجّلون", people.length)}
          ${zoom ? kpi("عبر Zoom", zoom) : ""}
          ${permit ? kpi("يحتاجون إذن دخول", permit) : ""}
          ${kpi("حضروا", people.filter((p) => p.attended).length)}
          ${owe.length ? kpi("دفعوا", `${owe.filter((p) => p.paid).length} من ${owe.length}`, `${paid} من ${due} ₪`) : ""}
        </div>
      </section>
      <div class="stats-2">${bars("الطعام", countBy(people, (p) => p.food))}${Object.keys(polls).length ? bars("التصويت", polls) : ""}</div>
      <section class="card">
        <div class="bar"><input id="pSearch" placeholder="بحث بالاسم أو المؤسسة…" aria-label="بحث"><button class="btn small ghost" id="bCsv">تنزيل Excel</button></div>
        <div class="table-wrap"><table class="people">
          <thead><tr><th>#</th><th>الاسم</th><th>المؤسسة</th><th>الحضور</th><th>الطعام</th><th>المبلغ</th><th>دفع</th><th>حضر</th><th>تواصل</th><th>ملاحظات</th>${editable ? "<th></th>" : ""}</tr></thead>
          <tbody>${people.map((p, i) => `<tr data-id="${esc(p.id)}" data-q="${esc((p.name + " " + (p.institution || "")).toLowerCase())}">
            <td>${i + 1}</td>
            <td><strong>${esc(p.name)}</strong><br><small class="muted">${esc([p.level, p.field].filter(Boolean).join(" · "))}</small></td>
            <td>${esc(p.institution)}</td>
            <td>${esc(p.attendance)}</td>
            <td>${esc(p.food)}</td>
            <td>${Number(p.amount) > 0 ? esc(p.amount) + " ₪" : "—"}</td>
            <td>${Number(p.amount) > 0 ? `<input type="checkbox" data-f="paid"${p.paid ? " checked" : ""}${editable ? "" : " disabled"} aria-label="دفع">` : ""}</td>
            <td><input type="checkbox" data-f="attended"${p.attended ? " checked" : ""}${editable ? "" : " disabled"} aria-label="حضر"></td>
            <td class="contact">${waLink(p.phone)}${mailLink(p.email)}</td>
            <td><small>${esc([p.notes, p.poll ? "تصويت: " + p.poll : ""].filter(Boolean).join(" · "))}</small></td>
            ${editable ? `<td><button class="link danger" data-del title="حذف التسجيل">✕</button></td>` : ""}
          </tr>`).join("") || `<tr><td colspan="11" class="muted empty">لا تسجيلات بعد.</td></tr>`}</tbody>
        </table></div>
      </section>
      ${editable ? `<form class="card form" id="fMsg">
        <h2>✉️ رسالة لكل المسجّلين (${people.length})</h2>
        <p class="hint">تُرسَل بالبريد من سند خلال 10 دقائق تقريبًا. مثلًا عند تحديد القاعة أو تغيير الموعد.</p>
        <div class="f"><label for="inMsgSub">الموضوع</label><input id="inMsgSub" maxlength="200" placeholder="مثلًا: القاعة تحدّدت"></div>
        <div class="f"><label for="inMsgBody">الرسالة</label><textarea id="inMsgBody" rows="5" maxlength="5000" required></textarea></div>
        <div class="actions"><button class="btn" type="submit">إرسال للجميع</button><p class="err" aria-live="polite"></p></div>
        ${(msgs.data || []).length ? `<h3>رسائل سابقة</h3><ul class="msgs">${msgs.data.map((x) => `<li><strong>${esc(x.subject || "(بدون موضوع)")}</strong> · ${esc(status[x.status] || x.status)}${x.sent_count != null ? (x.status === "failed" ? ` (وصلت إلى ${x.sent_count} فقط)` : " إلى " + x.sent_count) : ""} · <small class="muted">${esc(dt(x.created_at))}</small></li>`).join("")}</ul>` : ""}
      </form>` : ""}`;
    fillBars(app);
    document.getElementById("bBack").addEventListener("click", () => { draw(); window.scrollTo(0, 0); });
    document.getElementById("pSearch").addEventListener("input", (e) => {
      const q = e.target.value.trim().toLowerCase();
      app.querySelectorAll("tbody tr[data-q]").forEach((tr) => { tr.hidden = q && !tr.dataset.q.includes(q); });
    });
    document.getElementById("bCsv").addEventListener("click", () => downloadCsv(`تسجيلات ${m.date} ${shortName(m.university)}`,
      ["الاسم", "البريد", "الهاتف", "المؤسسة", "المرحلة", "المجال", "الحضور", "الطعام", "المبلغ", "دفع", "حضر", "تصويت", "ملاحظات", "موافقة الخصوصية", "وقت التسجيل"],
      people.map((p) => [p.name, p.email, p.phone, p.institution, p.level, p.field, p.attendance, p.food, p.amount, p.paid ? "نعم" : "", p.attended ? "نعم" : "", p.poll, p.notes, yn(p.privacy_ok), new Date(p.created_at).toLocaleString("en-GB", { timeZone: "Asia/Jerusalem" })])));
    app.querySelectorAll("tbody input[data-f]").forEach((cb) => cb.addEventListener("change", async () => {
      const id = cb.closest("tr").dataset.id;
      const { error } = await sb.from("registrations").update({ [cb.dataset.f]: cb.checked }).eq("id", id);
      if (error) { cb.checked = !cb.checked; return toast(errText(error), true); }
      const reg = S.regs.find((x) => x.meetup_id === m.id && x.id === id); if (reg) reg[cb.dataset.f] = cb.checked;
    }));
    app.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
      const tr = b.closest("tr");
      if (!confirm("حذف هذا التسجيل؟ لا يمكن التراجع.")) return;
      const { error } = await sb.from("registrations").delete().eq("id", tr.dataset.id);
      if (error) return toast(errText(error), true);
      toast("حُذف."); await refresh(); drawPeople(m);
    }));
    const f = document.getElementById("fMsg");
    if (f) f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const body = document.getElementById("inMsgBody").value.trim();
      const err = f.querySelector(".err");
      if (!body) return (err.textContent = "اكتبوا الرسالة.");
      if (!people.length) return (err.textContent = "لا يوجد مسجّلون بعد.");
      if (!confirm(`إرسال الرسالة إلى ${people.length} شخصًا؟`)) return;
      const { error } = await sb.from("meetup_messages").insert({ meetup_id: m.id, subject: document.getElementById("inMsgSub").value.trim() || null, body });
      if (error) return (err.textContent = errText(error));
      toast("ستُرسَل خلال 10 دقائق تقريبًا."); drawPeople(m);
    });
  }

  // ---------------------------------------------------------------------------
  // members (admins only): join requests and directory profiles waiting for approval
  // ---------------------------------------------------------------------------
  async function drawMembers(box) {
    box.innerHTML = `<p class="muted">جارٍ التحميل…</p>`;
    const [j, pr, pr2] = await Promise.all([
      allRows(() => sb.from("join_requests").select("id, created_at, name, email, phone, institution, level, field, hometown, contact_ok, whatsapp_ok, whatsapp, whatsapp_at, admin_note").order("created_at", { ascending: false })),
      allRows(() => sb.from("profiles").select("id, name_ar, name_en, university, stage, field, bio, visibility, approved, created_at").eq("approved", false).order("created_at")),
      allRows(() => sb.from("profiles").select("id, name_ar, name_en, university, field, visibility, badges").eq("approved", true).order("name_ar")),
    ]);
    const live = (pr2 && pr2.data) || []; // approved profiles: volunteer badge
    if (j.error) { box.innerHTML = `<p class="err">${esc(errText(j.error))}</p>`; return; }
    const all = j.data || [];
    const unis = [...new Set(all.map((x) => x.institution).filter(Boolean))].sort();
    box.innerHTML = `
      <section class="card">
        <h2>🙋 طلبات الانضمام (${all.length})</h2>
        <p class="hint">من استمارة الانضمام. أشّروا «في الواتساب» بعد إضافة الشخص لمجموعة سند، فيُحفظ متى ومن أضافه.
          كل طلب جديد فيه موافقة على الإضافة؛ الطلبات القديمة (من قبل سؤال الموافقة) تظهر بدون «✓ وافق»: لهؤلاء ابعثوا رابط الانضمام بدل الإضافة.</p>
        <div class="bar filters">
          <input id="jSearch" placeholder="بحث بالاسم، البريد، أو البلدة…" aria-label="بحث">
          <select id="jUni" aria-label="المؤسسة"><option value="">كل المؤسسات</option>${unis.map((u) => `<option>${esc(u)}</option>`).join("")}</select>
          <select id="jWa" aria-label="الواتساب"><option value="">الكل</option><option value="no" selected>لم يُضَف بعد</option><option value="yes">في الواتساب</option></select>
          <button class="btn small ghost" id="jCsv">تنزيل Excel</button>
          <button class="btn small ghost" id="jNews" title="كل من وافق على صفحة الخصوصية (وفيها تلقّي أخبار سند): من استمارة الانضمام ومن التسجيل للقاءات">📋 قائمة الأخبار</button>
        </div>
        <p class="muted small" id="jCount"></p>
        <div class="table-wrap"><table class="people">
          <thead><tr><th>التاريخ</th><th>الاسم</th><th>المؤسسة</th><th>اللقب</th><th>المجال</th><th>البلدة</th><th>تواصل</th><th>في الواتساب</th><th>ملاحظة</th></tr></thead>
          <tbody>${all.map((x) => `<tr data-id="${esc(x.id)}" data-uni="${esc(x.institution || "")}" data-wa="${x.whatsapp ? "yes" : "no"}" data-q="${esc([x.name, x.email, x.hometown].join(" ").toLowerCase())}">
            <td><small>${esc(dt(x.created_at))}</small></td><td><strong>${esc(x.name)}</strong></td><td>${esc(x.institution)}</td><td>${esc(x.level)}</td><td>${esc(x.field)}</td><td>${esc(x.hometown)}</td>
            <td class="contact">${x.contact_ok === false ? '<small class="muted">لم يوافق على التواصل</small>' : waLink(x.phone) + mailLink(x.email)}</td>
            <td><input type="checkbox" data-f="whatsapp"${x.whatsapp ? " checked" : ""} aria-label="في الواتساب">${x.whatsapp_ok === true ? ' <small class="ok" title="وافق على الإضافة">✓ وافق</small>' : x.whatsapp_ok === false ? '<br><small class="warn">لم يوافق على الإضافة: ابعثوا رابطًا</small>' : ""}${x.whatsapp_at ? `<br><small class="muted">${esc(dt(x.whatsapp_at))}</small>` : ""}</td>
            <td><input class="note" data-f="admin_note" value="${esc(x.admin_note || "")}" maxlength="500" aria-label="ملاحظة"></td>
          </tr>`).join("")}</tbody>
        </table></div>
      </section>
      <section class="card">
        <h2>🪪 دليل الأعضاء: بانتظار الموافقة (${(pr.data || []).length})</h2>
        ${(pr.data || []).length ? (pr.data || []).map((p) => `<div class="pending" data-id="${esc(p.id)}">
          <p><strong>${esc(p.name_ar)}</strong>${p.name_en ? ` · <span dir="ltr">${esc(p.name_en)}</span>` : ""} · ${esc([p.university, p.field].filter(Boolean).join(" · "))}</p>
          ${p.bio ? `<p class="small">${esc(p.bio)}</p>` : ""}
          <p class="small muted">${p.visibility === "public" ? "يريد الظهور للعموم" : "مخفي"} · ${esc(dt(p.created_at))}</p>
          <button class="btn small" data-approve>موافقة</button>
        </div>`).join("") : `<p class="muted">لا ملفات بانتظار الموافقة.</p>`}
      </section>
      <section class="card">
        <h2>🙋 شارة «متطوّع/ة في سند» (${live.filter((p) => (p.badges || []).includes("volunteer")).length})</h2>
        <p class="hint">أشّروا المتطوّعين، فتظهر الشارة في ملفهم في دليل الأعضاء. الأعضاء أنفسهم لا يستطيعون إضافتها.</p>
        ${live.length ? `<div class="bar"><input id="bSearch" placeholder="بحث بالاسم…" aria-label="بحث"></div>
        <div class="badge-list">${live.map((p) => `<label class="check badge-row" data-id="${esc(p.id)}" data-q="${esc([p.name_ar, p.name_en].join(" ").toLowerCase())}">
          <input type="checkbox" data-badge="volunteer"${(p.badges || []).includes("volunteer") ? " checked" : ""}>
          <span><strong>${esc(p.name_ar)}</strong> <small class="muted">${esc([p.university, p.field, p.visibility === "public" ? "" : "مخفي"].filter(Boolean).join(" · "))}</small></span>
        </label>`).join("")}</div>` : `<p class="muted">لا ملفات منشورة بعد${pr2 && pr2.error ? " (حدّثوا قاعدة البيانات: 2026-12-profile-extras.sql)" : ""}.</p>`}
      </section>`;
    const rows = [...box.querySelectorAll("tbody tr[data-id]")];
    const apply = () => {
      const q = document.getElementById("jSearch").value.trim().toLowerCase(), u = document.getElementById("jUni").value, w = document.getElementById("jWa").value;
      let n = 0;
      rows.forEach((tr) => { tr.hidden = (q && !tr.dataset.q.includes(q)) || (u && tr.dataset.uni !== u) || (w && tr.dataset.wa !== w); if (!tr.hidden) n++; });
      document.getElementById("jCount").textContent = `يظهر ${n} من ${rows.length}`;
    };
    ["jSearch", "jUni", "jWa"].forEach((id) => document.getElementById(id).addEventListener(id === "jSearch" ? "input" : "change", apply));
    apply();
    document.getElementById("jCsv").addEventListener("click", () => {
      const shown = new Set(rows.filter((tr) => !tr.hidden).map((tr) => tr.dataset.id));
      downloadCsv("طلبات الانضمام", ["التاريخ", "الاسم", "البريد", "الهاتف", "المؤسسة", "اللقب", "المجال", "البلدة", "موافقة على التواصل", "موافقة على الإضافة", "في الواتساب", "ملاحظة"],
        all.filter((x) => shown.has(x.id)).map((x) => [new Date(x.created_at).toLocaleDateString("en-GB"), x.name, x.email, x.phone, x.institution, x.level, x.field, x.hometown, yn(x.contact_ok), yn(x.whatsapp_ok), x.whatsapp ? "نعم" : "", x.admin_note]));
    });
    // everyone who agreed to SANAD news: join answers that agreed to contact + registrants who ticked «أخبار سند» (one row per email)
    document.getElementById("jNews").addEventListener("click", async () => {
      const r = await allRows(() => sb.from("registrations").select("name, email, phone, institution, created_at").eq("privacy_ok", true).order("created_at", { ascending: false }));
      if (r.error) return toast(errText(r.error), true);
      const seen = new Set(), out = [];
      [...all.filter((x) => x.contact_ok === true).map((x) => [x, "استمارة الانضمام"]), ...(r.data || []).map((x) => [x, "تسجيل للقاء"])].forEach(([x, from]) => {
        const k = String(x.email || "").toLowerCase().trim();
        if (!k || seen.has(k)) return;
        seen.add(k); out.push([x.name, x.email, x.phone, x.institution, from]);
      });
      if (!out.length) return toast("لا أحد في القائمة بعد.");
      downloadCsv("قائمة أخبار سند", ["الاسم", "البريد", "الهاتف", "المؤسسة", "من أين"], out);
    });
    box.querySelectorAll("tbody [data-f]").forEach((el) => el.addEventListener("change", async () => {
      const tr = el.closest("tr"), v = el.type === "checkbox" ? el.checked : el.value.trim() || null;
      const { error } = await sb.from("join_requests").update({ [el.dataset.f]: v }).eq("id", tr.dataset.id);
      if (error) { if (el.type === "checkbox") el.checked = !el.checked; return toast(errText(error), true); }
      const x = all.find((y) => y.id === tr.dataset.id); if (x) x[el.dataset.f] = v;
      if (el.dataset.f === "whatsapp") { tr.dataset.wa = v ? "yes" : "no"; toast(v ? "سُجّل: في الواتساب." : "أُلغي."); }
      else toast("حُفظت الملاحظة.");
    }));
    const bs = document.getElementById("bSearch");
    if (bs) bs.addEventListener("input", () => { const q = bs.value.trim().toLowerCase(); box.querySelectorAll(".badge-row").forEach((r) => { r.hidden = q && !r.dataset.q.includes(q); }); });
    box.querySelectorAll("[data-badge]").forEach((cb) => cb.addEventListener("change", async () => {
      const row = cb.closest(".badge-row"), p = live.find((x) => x.id === row.dataset.id);
      const badges = new Set(p.badges || []);
      if (cb.checked) badges.add(cb.dataset.badge); else badges.delete(cb.dataset.badge);
      const { error } = await sb.from("profiles").update({ badges: [...badges] }).eq("id", p.id);
      if (error) { cb.checked = !cb.checked; return toast(errText(error), true); }
      p.badges = [...badges];
      toast(cb.checked ? "أُضيفت الشارة." : "أُزيلت الشارة.");
    }));
    box.querySelectorAll("[data-approve]").forEach((b) => b.addEventListener("click", async () => {
      const id = b.closest(".pending").dataset.id;
      const { error } = await sb.from("profiles").update({ approved: true }).eq("id", id);
      if (error) return toast(errText(error), true);
      toast("تمّت الموافقة."); b.closest(".pending").remove();
    }));
  }

  // ---------------------------------------------------------------------------
  // numbers: meetups (what this person may see) and, for admins, members
  // ---------------------------------------------------------------------------
  async function drawNumbers(box) {
    const t = today();
    const mine = S.meetups.filter((m) => S.admin || canEdit(m.university));
    const regs = S.regs.filter((r) => mine.some((m) => m.id === r.meetup_id));
    const past = mine.filter((m) => m.date < t);
    const pastRegs = regs.filter((r) => past.some((m) => m.id === r.meetup_id));
    const marked = past.filter((m) => regs.some((r) => r.meetup_id === m.id && r.attended)); // meetups where attendance was taken
    const markedRegs = regs.filter((r) => marked.some((m) => m.id === r.meetup_id));
    const rate = markedRegs.length ? Math.round((markedRegs.filter((r) => r.attended).length / markedRegs.length) * 100) + "%" : "—";
    const perMeetup = mine.slice().sort((a, b) => b.date.localeCompare(a.date)).map((m) => {
      const rs = regs.filter((r) => r.meetup_id === m.id);
      return `<tr><td>${esc(dateAr(m.date, { day: "numeric", month: "short", year: "2-digit" }))}</td><td>${esc(shortName(m.university))}</td><td>${esc(L(m.title) || "—")}</td>
        <td>${rs.length}</td><td>${rs.filter((r) => r.attended).length || (m.date < t ? "—" : "")}</td><td>${rs.filter((r) => Number(r.amount) > 0 && r.paid).length}/${rs.filter((r) => Number(r.amount) > 0).length}</td></tr>`;
    }).join("");
    box.innerHTML = `
      <h2 class="sec">📅 اللقاءات${S.admin ? "" : " (جامعاتكم)"}</h2>
      <div class="kpis">
        ${kpi("لقاءات", mine.length, `${past.length} سابقة · ${mine.length - past.length} قادمة`)}
        ${kpi("تسجيلات", regs.length, past.length ? `بمعدّل ${Math.round(pastRegs.length / past.length)} للقاء` : "")}
        ${kpi("نسبة الحضور", rate, marked.length ? `في ${marked.length} لقاءات سُجّل فيها الحضور` : "أشّروا «حضر» لتظهر")}
      </div>
      <div class="stats-2">
        ${bars("تسجيلات حسب الجامعة", countBy(regs, (r) => shortName((mine.find((m) => m.id === r.meetup_id) || {}).university)))}
        ${bars("المسجّلون حسب المرحلة", countBy(regs, (r) => r.level))}
        ${bars("الطعام الأكثر طلبًا", countBy(regs.filter((r) => r.food && r.food !== "بدون طعام"), (r) => r.food), { top: 10 })}
        ${bars("من أين يأتي المسجّلون", countBy(regs, (r) => r.institution), { top: 10 })}
      </div>
      <section class="card"><h3>كل لقاء</h3><div class="table-wrap"><table class="people"><thead><tr><th>التاريخ</th><th>الجامعة</th><th>الموضوع</th><th>سجّلوا</th><th>حضروا</th><th>دفعوا</th></tr></thead><tbody>${perMeetup || `<tr><td colspan="6" class="muted">لا لقاءات بعد.</td></tr>`}</tbody></table></div></section>
      ${S.admin ? `<h2 class="sec">👤 الأعضاء</h2><div id="memberNumbers"><p class="muted">جارٍ التحميل…</p></div>` : ""}`;
    fillBars(box);
    if (!S.admin) return;
    const [j, pr] = await Promise.all([
      allRows(() => sb.from("join_requests").select("created_at, institution, level, field, gender, birth_year, hometown, whatsapp, academic_status").order("created_at")),
      allRows(() => sb.from("profiles").select("approved, visibility").order("created_at")),
    ]);
    const el = document.getElementById("memberNumbers");
    if (!el) return;
    if (j.error) { el.innerHTML = `<p class="err">${esc(errText(j.error))}</p>`; return; }
    const js = j.data || [], profs = pr.data || [];
    // last 12 months, oldest first
    const months = {}, now = new Date();
    for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months[d.toLocaleDateString("ar-PS-u-nu-latn", { month: "short", year: "2-digit" })] = 0; }
    js.forEach((x) => { const k = new Date(x.created_at).toLocaleDateString("ar-PS-u-nu-latn", { month: "short", year: "2-digit" }); if (k in months) months[k]++; });
    const age = (y) => { if (!y) return ""; const a = now.getFullYear() - y; return a < 22 ? "أقل من 22" : a < 26 ? "22–25" : a < 30 ? "26–29" : a < 35 ? "30–34" : "35 وأكثر"; };
    const ageOrder = ["أقل من 22", "22–25", "26–29", "30–34", "35 وأكثر"];
    const ages = countBy(js, (x) => age(x.birth_year));
    el.innerHTML = `
      <div class="kpis">
        ${kpi("طلبات انضمام", js.length, `${js.filter((x) => new Date(x.created_at) > new Date(Date.now() - 30 * 864e5)).length} في آخر 30 يومًا`)}
        ${kpi("في الواتساب", js.filter((x) => x.whatsapp).length, `${js.filter((x) => !x.whatsapp).length} بانتظار الإضافة`)}
        ${kpi("ملفات في الدليل", profs.filter((p) => p.approved).length, `${profs.filter((p) => p.approved && p.visibility === "public").length} عامة · ${profs.filter((p) => !p.approved).length} بانتظار الموافقة`)}
      </div>
      <div class="stats-2">
        ${bars("طلبات الانضمام في آخر 12 شهرًا", months, { keepOrder: true })}
        ${bars("حسب المؤسسة", countBy(js, (x) => x.institution))}
        ${bars("حسب المستوى الأكاديمي", countBy(js, (x) => x.level))}
        ${bars("حسب المجال", countBy(js, (x) => x.field))}
        ${bars("حسب العمر", Object.fromEntries(ageOrder.filter((k) => ages[k]).map((k) => [k, ages[k]])), { keepOrder: true })}
        ${bars("البلدات الأكثر (أعلى 10)", countBy(js, (x) => (x.hometown || "").trim()), { top: 10 })}
        ${Object.keys(countBy(js, (x) => x.gender)).length ? bars("حسب الجنس", countBy(js, (x) => x.gender)) : ""}
      </div>`;
    fillBars(el);
  }

  // ---------------------------------------------------------------------------
  // start
  // ---------------------------------------------------------------------------
  sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") { S.user = null; drawSignIn(""); } });
  sb.auth.getSession().then(({ data }) => {
    if (data && data.session) { S.user = data.session.user; loadAll(); } else drawSignIn("");
  });
})();
