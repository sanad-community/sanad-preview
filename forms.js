/*
  Forms in the site's design (join, Sanadak mentees, Sanadak mentors).
  Answers are sent straight to the matching Google Form (and its Google Sheet); the website stores nothing.

  The questions come from data/forms/<key>.json, which scripts/sync_forms.py refreshes daily from the
  live Google Forms, so changes made in Google Forms reach the site by themselves.
  English and Hebrew labels, hints and page texts live in data/forms/i18n.json (editable in Pages CMS);
  a question without an English label is shown in Arabic.
  If a form uses a question type this page can't show, the embedded Google Form is shown instead.
  Which form a page shows: <div id="siteForm" data-form="join"> or form.html?f=mentee

  Local meetups (meetup.html?m=<id>) use ONE Google Form for every meetup. The meetup itself comes from
  data/meetups.json: its details are shown above the form, the question titled «رمز اللقاء» is filled
  with the meetup's id automatically, and the food question («الطعام») offers that meetup's food options.
*/
// Each university can have meetup defaults (data/meetup-defaults.json, «إعدادات اللقاءات لكل جامعة» in the editor):
// anything a meetup leaves empty (or set to "default") is taken from its university's defaults.
// The same rule is in forms.js and the Apps Script (Code.gs).
function withMeetupDefaults(m, all) {
  const d = (all || []).find((x) => x && x.university === m.university) || {};
  const empty = (v) => v == null || v === "" || v === "default" || (Array.isArray(v) ? !v.length : typeof v === "object" && !Object.values(v).some((x) => String(x || "").trim()));
  const out = { ...m };
  ["start", "end", "mode", "place", "foodMode", "food", "foodNote", "price", "paymentLink"].forEach((k) => { if (empty(out[k]) && !empty(d[k])) out[k] = d[k]; });
  out.entryPermit = !!(m.entryPermit || d.entryPermit);
  if (empty(out.mode)) out.mode = "in-person";
  if (empty(out.foodMode)) out.foodMode = (out.food || []).length ? "choices" : "none";
  return out;
}

(async function () {
  const TEXT = {
    optional: { ar: "اختياري", en: "Optional", he: "לא חובה" },
    choose: { ar: "اختاروا…", en: "Choose…", he: "בחרו…" },
    submit: { ar: "إرسال", en: "Submit", he: "שליחה" },
    sending: { ar: "جارٍ الإرسال…", en: "Sending…", he: "שולח…" },
    errOneOf: { ar: "عبّوا رابطًا واحدًا على الأقل من هذه الروابط", en: "Please fill in at least one of these links", he: "נא למלא לפחות קישור אחד מאלה" },
    errRequired: { ar: "يرجى تعبئة هذا الحقل", en: "Please fill in this field", he: "נא למלא את השדה הזה" },
    errEmail: { ar: "يرجى كتابة بريد إلكتروني صحيح", en: "Please enter a valid email", he: "נא לכתוב כתובת מייל תקינה" },
    errPhone: { ar: "يرجى كتابة رقم هاتف صحيح", en: "Please enter a valid phone number", he: "נא לכתוב מספר טלפון תקין" },
    confirmEmail: { ar: "أعيدوا كتابة البريد الإلكتروني للتأكيد", en: "Type the email again to confirm", he: "הקלידו שוב את המייל לאימות" },
    confirmPhone: { ar: "أعيدوا كتابة رقم الهاتف للتأكيد", en: "Type the phone number again to confirm", he: "הקלידו שוב את מספר הטלפון לאימות" },
    errMismatchEmail: { ar: "البريدان غير متطابقين", en: "The two emails don't match", he: "שתי כתובות המייל לא תואמות" },
    errMismatchPhone: { ar: "الرقمان غير متطابقين", en: "The two numbers don't match", he: "שני המספרים לא תואמים" },
    match: { ar: "✓ متطابق", en: "✓ Match", he: "✓ תואם" },
    noPaste: { ar: "اكتبوه بأنفسكم بدل اللصق، حتى نتأكّد أنه صحيح.", en: "Please type it yourself instead of pasting, so we know it's right.", he: "נא להקליד בעצמכם במקום להדביק, כדי לוודא שהוא נכון." },
    errYear: { ar: "يرجى كتابة سنة صحيحة (مثلًا 1998)", en: "Please enter a valid year (e.g. 1998)", he: "נא לכתוב שנה תקינה (למשל 1998)" },
    errSend: { ar: "تعذّر الإرسال. يمكنكم المحاولة مجددًا أو استخدام نموذج Google.", en: "Couldn't send. Please try again or use the Google Form.", he: "השליחה נכשלה. אפשר לנסות שוב או להשתמש בטופס של Google." },
    doneTitle: { ar: "شكرًا لكم! 💚", en: "Thank you! 💚", he: "תודה! 💚" },
    doneHome: { ar: "العودة إلى الرئيسية", en: "Back to home", he: "חזרה לעמוד הבית" },
    privacy: { ar: "تُرسل الإجابات مباشرة إلى نموذج Google الخاص بمجتمع سند، ولا يحفظ الموقع أي معلومات.", en: "Answers go directly to SANAD's Google Form; the website stores nothing.", he: "התשובות נשלחות ישירות לטופס Google של קהילת סנד, והאתר לא שומר שום מידע." },
    privacyPage: { ar: "صفحة الخصوصية", en: "Privacy page", he: "דף הפרטיות" },
    privacyRead: { ar: "اقرأوا صفحة الخصوصية ↗", en: "Read the privacy page ↗", he: "לקריאת דף הפרטיות ↗" },
    google: { ar: "تفضّلون نموذج Google؟", en: "Prefer the Google Form?", he: "מעדיפים את טופס Google?" },
    notFound: { ar: "لم نجد هذا النموذج.", en: "We couldn't find this form.", he: "לא מצאנו את הטופס הזה." },
    meetupClosed: { ar: "التسجيل لهذا اللقاء مغلق أو أن اللقاء غير موجود.", en: "Registration for this meetup is closed, or the meetup doesn't exist.", he: "ההרשמה למפגש הזה סגורה, או שהמפגש לא קיים." },
    meetupOthers: { ar: "اللقاءات المفتوحة للتسجيل:", en: "Meetups open for registration:", he: "מפגשים פתוחים להרשמה:" },
    meetupNone: { ar: "تابعونا على إنستغرام وواتساب لمعرفة موعد اللقاء القادم.", en: "Follow us on Instagram and WhatsApp to hear about the next meetup.", he: "עקבו אחרינו באינסטגרם ובוואטסאפ כדי לדעת מתי המפגש הבא." },
    meetupDefault: { ar: "لقاء سند المحلي –", en: "SANAD local meetup –", he: "מפגש סנד מקומי –" },
    when: { ar: "الموعد", en: "When", he: "מתי" },
    where: { ar: "المكان", en: "Where", he: "איפה" },
    zoomOnly: { ar: "عبر Zoom (يصلكم الرابط بالبريد بعد التسجيل)", en: "On Zoom (the link is emailed to you after registering)", he: "בזום (הקישור יישלח אליכם במייל אחרי ההרשמה)" },
    zoomToo: { ar: "أو عبر Zoom (يصلكم الرابط بالبريد بعد التسجيل)", en: "or on Zoom (the link is emailed to you after registering)", he: "או בזום (הקישור יישלח אליכם במייל אחרי ההרשמה)" },
    deadline: { ar: "التسجيل حتى", en: "Register by", he: "הרשמה עד" },
    addCal: { ar: "أضيفوا إلى التقويم", en: "Add to calendar", he: "הוסיפו ליומן" },
    fee: { ar: "الرسوم", en: "Fee", he: "עלות" },
    payNow: { ar: "ادفعوا الآن", en: "Pay now", he: "שלמו עכשיו" },
    notMember: { ar: "لستم أعضاء في مجتمع سند بعد؟ التسجيل للقاء لا يجعلكم أعضاء. انضمّوا عبر استمارة الانضمام لتصلكم أخبار المجتمع وتنضمّوا إلى مجموعاته.", en: "Not a SANAD member yet? Registering for a meetup doesn't make you a member. Join through the join form to get the community's news and join its groups.", he: "עוד לא חברים בסנד? ההרשמה למפגש לא הופכת אתכם לחברים. הצטרפו דרך טופס ההצטרפות כדי לקבל את החדשות של הקהילה ולהצטרף לקבוצות שלה." },
    joinBtn: { ar: "الانضمام إلى سند", en: "Join SANAD", he: "הצטרפות לסנד" },
    preview: { ar: "نسخة تجريبية للنقاش: لا تُرسَل الإجابات إلى أي مكان.", en: "Draft for discussion: answers are not sent anywhere.", he: "טיוטה לדיון: התשובות לא נשלחות לשום מקום." },
    previewDone: { ar: "هذه نسخة تجريبية، لذلك لم تُرسَل الإجابات. هكذا ستبدو الرسالة بعد الإرسال.", en: "This is a draft, so nothing was sent. This is what people will see after submitting.", he: "זו טיוטה, ולכן שום דבר לא נשלח. כך ייראה המסך אחרי השליחה." },
    payNote: { ar: "يُثبَّت مكانكم بعد الدفع.", en: "Your seat is confirmed once you pay.", he: "המקום שלכם נשמר אחרי התשלום." },
  };

  const root = document.getElementById("siteForm");
  if (!root) return;
  const key = root.dataset.form || new URLSearchParams(location.search).get("f");
  const lang = () => (["en", "he"].includes(document.documentElement.lang) ? document.documentElement.lang : "ar");
  // Hebrew falls back to English, then Arabic
  const L = (o) => { const l = lang(); return o[l] || (l !== "ar" && o.en) || o.ar; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // bilingual text node: swapped in place when the language changes, so typed answers are kept
  const da = (o) => `data-ar="${esc(o.ar || "")}" data-en="${esc(o.en || "")}" data-he="${esc(o.he || "")}"`;
  const bi = (o) => `<span ${da(o)}>${esc(L(o))}</span>`;
  const relabel = () => document.querySelectorAll("#siteForm [data-ar], .form-hero [data-ar], title[data-ar]").forEach((el) => { const l = lang(); el.textContent = el.dataset[l] || (l !== "ar" && el.dataset.en) || el.dataset.ar; });
  new MutationObserver(relabel).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  // Build the form from the synced Google Form + translations
  let F;
  try {
    const [synced, i18n] = await Promise.all([`data/forms/${key}.json`, "data/forms/i18n.json"].map((u) => fetch(u, { cache: "no-cache" }).then((r) => {
      if (!r.ok) throw new Error(u);
      return r.json();
    })));
    const tr = (i18n.forms || []).find((x) => x.key === key) || {};
    const trFields = Object.fromEntries((tr.fields || []).map((f) => [f.id, f]));
    const pair = (o, fallbackAr) => ({ ar: (o && o.ar) || fallbackAr || (o && o.en) || "", en: (o && o.en) || (o && o.ar) || fallbackAr || "", he: (o && o.he) || "" });
    const tidy = (v) => String(v).replace(/\\/g, "/").replace(/\s+/g, " ").trim();
    F = {
      ...synced,
      kicker: pair(tr.kicker || synced.kicker), title: pair(tr.title || synced.title), intro: pair(tr.intro || synced.intro), done: pair(tr.done || synced.done),
      groups: synced.groups.map((g, gi) => ({
        ...pair((tr.groups || [])[gi] || (g.title && typeof g.title === "object" ? g.title : null), typeof g.title === "string" ? g.title : ((tr.groups || [])[gi] || {}).ar),
        gid: g.id, next: g.next,
        fields: g.fields.map((f) => {
          const x = trFields[f.id] || {};
          const opts = Object.fromEntries((x.options || []).map((o) => [o.value, o]));
          return {
            ...f, ar: f.label, en: x.en || f.en || f.label, he: x.he || f.he || "",
            hint: x.hint || (f.hint ? (typeof f.hint === "object" ? f.hint : { ar: f.hint, en: f.hint }) : null),
            showIf: x.showIf || f.showIf, wide: x.wide || f.wide,
            // an option is a plain value, or { value, en, he, goTo } where goTo names the section it leads to
            options: f.options && f.options.map((o) => { const v = typeof o === "object" ? o.value : o; const t = opts[v] || (typeof o === "object" ? o : {});
              return { value: v, ar: t.ar || tidy(v), en: t.en || tidy(v), he: t.he || "", goTo: typeof o === "object" ? o.goTo : undefined }; }),
          };
        }),
      })),
    };
  } catch (e) {
    root.innerHTML = `<p class="lead">${bi(TEXT.notFound)}</p>`;
    return;
  }
  // The consent questions (the same titles in the meetup and join Google Forms and their Apps Scripts):
  // English and Hebrew by title, since their Google ids change from form to form. All of them are required.
  const CONSENT_TR = {
    "الخصوصية": { en: "Privacy", he: "פרטיות", opts: [
      [/ويستعملها/, "I have read the privacy page, and I agree that SANAD may store and use this information as described there.",
        "קראתי את דף הפרטיות, ואני מסכים/ה שסנד תשמור ותשתמש במידע הזה כמתואר בו."],
      [/وأوافق عليها/, "I have read the privacy page and agree to it.", "קראתי את דף הפרטיות ואני מסכים/ה לו."]] },
    "الموافقة على التواصل": { en: "Agreement to be contacted", he: "הסכמה ליצירת קשר", opts: [
      [/عضويتي/, "I agree that SANAD may contact me by email and WhatsApp about my membership and community activities. I can ask them to stop at any time.",
        "אני מסכים/ה שסנד תיצור איתי קשר במייל ובוואטסאפ בנוגע לחברות שלי ולפעילויות הקהילה. אפשר לבקש להפסיק בכל עת."]] },
    "الصور": { en: "Photos", he: "צילומים", opts: [
      [/صور فعاليات/, "I agree to appear in published photos of SANAD events.", "אני מסכים/ה להופיע בתמונות שמתפרסמות מאירועי סנד."]] },
    "مجموعة واتساب سند": { en: "SANAD WhatsApp group", he: "קבוצת הוואטסאפ של סנד", opts: [[/إضافتي/,
      "I agree to be added to the SANAD WhatsApp group, and I know the group's members can see my number.",
      "אני מסכים/ה שיוסיפו אותי לקבוצת הוואטסאפ של סנד, וידוע לי שחברי הקבוצה יכולים לראות את המספר שלי."]] },
  };
  const PRIVACY_HINT = { ar: "نستخدم هذه المعلومات لإضافتكم إلى مجتمع سند، التواصل معكم، ولأغراض إحصائية. يطّلع عليها فريق سند فقط، ولا نشاركها مع أي جهة. يمكنكم طلب تعديل معلوماتكم أو حذفها في أي وقت عبر sanad.research.community@gmail.com.",
    en: "We use this information to add you to the SANAD community, to contact you, and for statistics. Only the SANAD team sees it, and we don't share it with anyone. You can ask us to correct or delete it at any time at sanad.research.community@gmail.com.",
    he: "אנחנו משתמשים במידע הזה כדי לצרף אתכם לקהילת סנד, ליצור איתכם קשר ולצורכי סטטיסטיקה. רק צוות סנד רואה אותו, ואנחנו לא משתפים אותו עם אף גורם. אפשר לבקש לתקן או למחוק את המידע בכל עת בכתובת sanad.research.community@gmail.com." };
  F.groups.forEach((g) => g.fields.forEach((f) => {
    if (f.hint && /بخصوص اللقاء/.test(f.hint.ar) && f.hint.en === f.hint.ar)
      f.hint = { ar: f.hint.ar, en: "To contact you about the meetup.", he: "כדי ליצור איתכם קשר בנוגע למפגש." };
    const title = String(f.ar).trim(), t = CONSENT_TR[title];
    if (!t) return;
    if (title === "الخصوصية") f.privacyLink = true; // a link to the privacy page under the question
    if (f.en === f.ar) f.en = t.en;
    if (!f.he) f.he = t.he;
    // the Google help texts carry the page's address; here the link below replaces it
    if (f.hint && /privacy\.html/.test(f.hint.ar || "")) f.hint = title === "الخصوصية" && !["meetup", "suggestions"].includes(key) ? PRIVACY_HINT : null; // (that text speaks of joining)
    (f.options || []).forEach((o) => { const x = t.opts.find(([re]) => re.test(o.value)); if (x && o.en === o.ar) { o.en = x[1]; o.he = o.he || x[2]; } });
  }));

  let meetup = null;
  if (key === "meetup") {
    meetup = await prepareMeetup();
    if (!meetup) return;
  }
  document.getElementById("formKicker").innerHTML = bi(F.kicker);
  // Safety net: a question type we can't render -> show the Google Form itself
  if (F.unsupported && F.unsupported.length) {
    document.getElementById("formTitle").innerHTML = bi(F.title);
    document.getElementById("formIntro").innerHTML = bi(F.intro);
    root.innerHTML = `<iframe class="jf-embed" src="${esc(F.embed)}" title="${esc(L(F.title))}"></iframe>`;
    return;
  }
  document.getElementById("formTitle").innerHTML = bi(F.title);
  document.getElementById("formIntro").innerHTML = bi(F.intro);
  const titleEl = document.querySelector("title");
  titleEl.dataset.ar = `${F.title.ar} | SANAD`; titleEl.dataset.en = `${F.title.en} | SANAD`; titleEl.dataset.he = F.title.he ? `${F.title.he} | SANAD` : "";
  titleEl.textContent = L(titleEl.dataset);

  // typed twice, by hand: the personal email and the phone (not the optional university email)
  const twice = (f) => (f.type === "email" || f.type === "tel") && !/الجامعي|university/i.test(String(f.ar || f.label || ""));
  function fieldHtml(f) {
    const name = `entry.${f.id}`;
    // filled automatically (e.g. which meetup); kept out of sight but still sent
    if (f.fixed != null) return `<div class="jf-field jf-fixed" data-id="${f.id}"><input type="hidden" name="${name}" value="${esc(f.fixed)}"><p class="jf-error"></p></div>`;
    const star = f.required ? ' <span class="jf-req" aria-hidden="true">*</span>' : f.oneOf ? "" : ` <span class="jf-opt">(${bi(TEXT.optional)})</span>`;
    const hint = f.hint ? `<span class="jf-hint">${bi(f.hint)}</span>` : "";
    const req = f.required ? " required" : "";
    const cls = `jf-field${f.wide || f.type === "textarea" || f.type === "radio" ? " jf-wide" : ""}`;
    if (f.type === "checkbox") {
      return `<fieldset class="${cls} jf-wide" data-id="${f.id}"${f.showIf ? " hidden" : ""}><legend class="jf-label">${bi(f)}${star}</legend>${hint}
        <div class="jf-choices">${f.options.map((o) => `<label class="jf-choice"><input type="checkbox" name="${name}" value="${esc(o.value)}"><span ${da(o)}>${esc(L(o))}</span></label>`).join("")}</div>
        ${f.privacyLink ? `<a class="jf-hint" href="privacy.html" target="_blank" rel="noopener" ${da(TEXT.privacyRead)}>${esc(L(TEXT.privacyRead))}</a>` : ""}
        <p class="jf-error" aria-live="polite"></p></fieldset>`;
    }
    if (f.type === "radio") {
      return `<fieldset class="${cls}" data-id="${f.id}"${f.showIf ? " hidden" : ""}><legend class="jf-label">${bi(f)}${star}</legend>${hint}
        <div class="jf-choices">${f.options.map((o, i) => `<label class="jf-choice"><input type="radio" name="${name}" value="${esc(o.value)}"${i === 0 ? req : ""}><span ${da(o)}>${esc(L(o))}</span></label>`).join("")}</div>
        <p class="jf-error" aria-live="polite"></p></fieldset>`;
    }
    let input;
    if (f.type === "select") {
      input = `<select id="f${f.id}" name="${name}"${req}><option value="" ${da(TEXT.choose)}>${esc(L(TEXT.choose))}</option>${f.options.map((o) => `<option value="${esc(o.value)}" ${da(o)}>${esc(L(o))}</option>`).join("")}</select>`;
    } else if (f.type === "textarea") {
      input = `<textarea id="f${f.id}" name="${name}" rows="3"${req}></textarea>`;
    } else {
      const type = f.type === "year" ? "text" : f.type;
      const extra = f.type === "year" ? ' inputmode="numeric" maxlength="4"' : f.type === "tel" ? ' inputmode="tel" dir="ltr"' : f.type === "email" || f.type === "url" ? ' dir="ltr"' : "";
      input = `<input id="f${f.id}" name="${name}" type="${type}"${f.auto ? ` autocomplete="${f.auto}"` : ""}${extra}${req}${twice(f) ? " data-nocopy" : ""}>`;
      // email and phone are typed twice (no copy and paste), so a typo can't slip through
      if (twice(f)) {
        const t = f.type === "email" ? TEXT.confirmEmail : TEXT.confirmPhone;
        input += `<label class="jf-sublabel" for="f${f.id}c" ${da(t)}>${esc(L(t))}</label>
          <input id="f${f.id}c" class="jf-confirm" type="${type}" autocomplete="off"${extra}><span class="jf-match" hidden ${da(TEXT.match)}>${esc(L(TEXT.match))}</span>`;
      }
    }
    return `<div class="${cls}" data-id="${f.id}"${f.showIf ? " hidden" : ""}><label class="jf-label" for="f${f.id}">${bi(f)}${star}</label>${hint}${input}<p class="jf-error" aria-live="polite"></p></div>`;
  }

  root.innerHTML = `
    ${meetup ? meetup.infoHtml : ""}
    ${F.preview ? `<p class="jf-preview">${bi(TEXT.preview)}</p>` : ""}
    <form class="jf" novalidate>
      ${F.groups.map((g, i) => `
        <section class="jf-group" data-group="${i}">
          <h2><span class="jf-step">${i + 1}</span>${bi(g)}</h2>
          <div class="jf-grid">${g.fields.map(fieldHtml).join("")}</div>
        </section>`).join("")}
      <div class="jf-footer">
        <button type="submit" class="btn btn-primary jf-submit">${bi(TEXT.submit)}</button>
        <p class="jf-send-error" aria-live="polite"></p>
        ${(() => { // the privacy page link, unless a question already links to it
          const linked = F.groups.some((g) => g.fields.some((f) => f.privacyLink));
          const parts = [F.google ? bi(TEXT.privacy) : "", linked ? "" : `<a href="privacy.html" target="_blank" rel="noopener">${bi(TEXT.privacyPage)}</a>`,
            F.google ? `<a href="${F.google}" target="_blank" rel="noopener">${bi(TEXT.google)}</a>` : ""];
          return parts.some(Boolean) ? `<p class="jf-privacy">${parts[0]} ${[parts[1], parts[2]].filter(Boolean).join(" · ")}</p>` : "";
        })()}
      </div>
    </form>
    <div class="jf-done" hidden>
      <div class="jf-done-icon" aria-hidden="true">✓</div>
      <h2>${bi(TEXT.doneTitle)}</h2>
      <p>${bi(F.preview ? TEXT.previewDone : F.done)}</p>
      ${meetup && meetup.payUrl ? `<p class="jf-pay-note">${bi(TEXT.payNote)}</p>` : ""}
      ${meetup ? `<div class="jf-join-note" hidden><p>${bi(TEXT.notMember)}</p><a class="btn btn-ghost btn-small" href="join.html">${bi(TEXT.joinBtn)}</a></div>` : ""}
      <div class="actions jf-done-actions">
        ${meetup && meetup.payUrl ? `<a class="btn btn-primary" href="${esc(meetup.payUrl)}" target="_blank" rel="noopener">${bi(TEXT.payNow)}</a>` : ""}
        ${meetup ? `<a class="btn ${meetup.payUrl ? "btn-ghost" : "btn-primary"}" href="${esc(meetup.calendarUrl)}" target="_blank" rel="noopener">${bi(TEXT.addCal)}</a>` : ""}
        <a class="btn ${meetup ? "btn-ghost" : "btn-primary"}" href="index.html">${bi(TEXT.doneHome)}</a>
      </div>
    </div>`;

  const form = root.querySelector("form");
  const all = F.groups.flatMap((g) => g.fields);

  // conditional fields (e.g. "other institution")
  const syncConditional = () => all.filter((f) => f.showIf).forEach((f) => {
    const src = form.elements[`entry.${f.showIf.id}`];
    const show = !!src && [].concat(f.showIf.value).includes(src.value);
    const box = form.querySelector(`.jf-field[data-id="${f.id}"]`);
    box.hidden = !show;
  });
  form.addEventListener("change", syncConditional);

  // Sections by answer (like Google Forms' "go to section based on answer"): starting from the first
  // section, follow the chosen options' goTo (or the section's own "next", or simply the next one).
  // Sections off the path are hidden, not required and not sent. Until a branching question is
  // answered, the sections after it stay hidden.
  const sections = [...form.querySelectorAll(".jf-group")];
  const branching = F.groups.some((g) => g.gid || g.fields.some((f) => (f.options || []).some((o) => o.goTo)));
  let visited = F.groups.map((g, i) => i);
  const indexOf = (target) => (typeof target === "number" ? target : F.groups.findIndex((g) => g.gid === target));
  const syncSections = () => {
    if (!branching) return;
    visited = [];
    let i = 0;
    while (i >= 0 && i < F.groups.length && !visited.includes(i)) {
      visited.push(i);
      const g = F.groups[i];
      let target, waiting = false;
      g.fields.forEach((f) => {
        if (!(f.options || []).some((o) => o.goTo)) return;
        const chosen = f.options.find((o) => o.value === values(f)[0]);
        if (!chosen) waiting = true;
        else if (chosen.goTo) target = chosen.goTo;
      });
      if (waiting) break;
      const next = target || g.next;
      if (next === "end") break;
      i = next ? indexOf(next) : i + 1;
    }
    sections.forEach((sec, k) => { sec.hidden = !visited.includes(k); });
    visited.forEach((k, n) => { sections[k].querySelector(".jf-step").textContent = n + 1; });
  };
  form.addEventListener("change", syncSections);
  const isShown = (f) => { const box = form.querySelector(`.jf-field[data-id="${f.id}"]`); return !box.hidden && !box.closest(".jf-group").hidden; };

  // all chosen/typed values of a question (checkboxes can have several)
  const values = (f) => {
    if (f.type === "checkbox") return [...form.querySelectorAll(`input[name="entry.${f.id}"]:checked`)].map((i) => i.value);
    const el = form.elements[`entry.${f.id}`];
    const v = ((el && el.value) || "").trim();
    return v ? [v] : [];
  };

  syncSections();

  function check(f) {
    const box = form.querySelector(`.jf-field[data-id="${f.id}"]`);
    if (!isShown(f)) return true;
    const value = values(f).join(",");
    let err = "";
    if (f.required && !value) err = L(TEXT.errRequired);
    // "at least one of": fields sharing f.oneOf (e.g. the links) — one of them is enough
    else if (f.oneOf && !value && !all.some((x) => x.oneOf === f.oneOf && isShown(x) && values(x).join(""))) err = L(TEXT.errOneOf);
    else if (value && f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) err = L(TEXT.errEmail);
    else if (value && f.type === "year" && !/^(19|20)\d{2}$/.test(value)) err = L(TEXT.errYear);
    else if (value && f.type === "tel" && (!/^[\d\s()+\-.]+$/.test(value) || value.replace(/\D/g, "").length < 9 || value.replace(/\D/g, "").length > 15)) err = L(TEXT.errPhone);
    const confirm = box.querySelector(".jf-confirm");
    if (!err && confirm && value && norm(f, confirm.value) !== norm(f, value)) err = L(f.type === "email" ? TEXT.errMismatchEmail : TEXT.errMismatchPhone);
    box.classList.toggle("has-error", !!err);
    box.querySelector(".jf-error").textContent = err;
    return !err;
  }
  // the same email / number, ignoring case and spaces (and anything but digits in a phone number)
  const norm = (f, v) => (f.type === "tel" ? String(v).replace(/\D/g, "") : String(v).trim().toLowerCase());
  const markMatch = (box) => {
    const f = all.find((x) => x.id === box.dataset.id), c = box.querySelector(".jf-confirm"), v = values(f).join("");
    box.querySelector(".jf-match").hidden = !(v && c.value && norm(f, c.value) === norm(f, v));
  };
  form.addEventListener("input", (e) => { const box = e.target.closest(".jf-field"); if (box && box.querySelector(".jf-confirm")) markMatch(box); });
  // email and phone: no pasting into either box, and no copying out of the first one
  ["paste", "drop"].forEach((ev) => form.addEventListener(ev, (e) => {
    if (!e.target.classList || !(e.target.classList.contains("jf-confirm") || e.target.hasAttribute("data-nocopy"))) return;
    e.preventDefault();
    const box = e.target.closest(".jf-field");
    box.querySelector(".jf-error").textContent = L(TEXT.noPaste);
  }));
  ["copy", "cut"].forEach((ev) => form.addEventListener(ev, (e) => { if (e.target.hasAttribute && e.target.hasAttribute("data-nocopy")) e.preventDefault(); }));
  form.addEventListener("input", (e) => {
    const box = e.target.closest(".jf-field"), f = box && all.find((x) => x.id === box.dataset.id);
    if (f && f.oneOf) all.filter((x) => x.oneOf === f.oneOf).forEach((x) => { const b = form.querySelector(`.jf-field[data-id="${x.id}"]`); if (b && b.classList.contains("has-error")) check(x); });
  });
  form.addEventListener("focusout", (e) => {
    const box = e.target.closest(".jf-field");
    if (box && box.classList.contains("has-error")) check(all.find((f) => f.id === box.dataset.id));
  });
  form.addEventListener("change", (e) => {
    const box = e.target.closest(".jf-field");
    if (box && box.classList.contains("has-error")) check(all.find((f) => f.id === box.dataset.id));
  });

  // After sending. The website can't look up who is a member (that list is private), so the meetup page
  // shows the join note to everyone except a browser that sent the join form here; the confirmation
  // email says it only to people who really aren't members (Code.gs).
  const showDone = () => {
    form.hidden = true;
    const done = root.querySelector(".jf-done");
    let joined = false;
    try { joined = !!localStorage.getItem("sanad-joined"); } catch (err) {}
    const note = done.querySelector(".jf-join-note");
    if (note) note.hidden = joined;
    if (/^join/.test(key || "") && !F.preview) { try { localStorage.setItem("sanad-joined", "1"); } catch (err) {} }
    done.hidden = false;
    done.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const bad = all.filter((f) => !check(f));
    if (bad.length) {
      const first = form.querySelector(`.jf-field[data-id="${bad[0].id}"]`);
      first.scrollIntoView({ behavior: "smooth", block: "center" });
      const input = first.querySelector("input, select, textarea");
      if (input) input.focus({ preventScroll: true });
      return;
    }
    const btn = form.querySelector(".jf-submit");
    if (F.preview) {
      showDone();
      return;
    }
    btn.disabled = true;
    btn.innerHTML = bi(TEXT.sending);
    const body = new URLSearchParams();
    all.forEach((f) => {
      if (!isShown(f)) return;
      if (f.joinValues) { if (values(f).length) body.append(`entry.${f.id}`, values(f).join(" | ")); }
      else values(f).forEach((v) => body.append(`entry.${f.id}`, v));
    });
    // Google Forms with section breaks expect every page in the history
    body.append("pageHistory", branching ? visited.join(",") : F.pageHistory);
    body.append("fvv", "1");
    try {
      // Google doesn't allow reading the response cross-origin; a network error is the only failure we can see
      await fetch(F.action, { method: "POST", mode: "no-cors", body });
      showDone();
    } catch (err) {
      btn.disabled = false;
      btn.innerHTML = bi(TEXT.submit);
      form.querySelector(".jf-send-error").textContent = L(TEXT.errSend);
    }
  });

  // ---------- local meetups ----------
  // Finds the meetup from ?m=…, adapts the form to it, or shows the open meetups when it's closed.
  async function prepareMeetup() {
    let meetups = [], communities = [], meetupDefaults = [];
    try {
      [{ meetups }, { communities }] = await Promise.all(["data/meetups.json", "data/communities.json"].map((u) => fetch(u, { cache: "no-cache" }).then((r) => r.json())));
      ({ meetupDefaults } = await fetch("data/meetup-defaults.json", { cache: "no-cache" }).then((r) => r.json()));
    } catch (e) {}
    meetups = (meetups || []).map((m) => withMeetupDefaults(m, meetupDefaults));
    // same rules as app.js and the Google Apps Script
    const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "meetup";
    const uniOf = (m) => communities.find((c) => c.name.ar === m.university);
    const idOf = (m) => { if (m.id) return m.id; const c = uniOf(m); return `${m.date}-${slug(c && (c.short.en || c.name.en))}`; };
    const dayOf = (d) => { const [y, mo, da] = String(d).split("-").map(Number); return new Date(y, mo - 1, da); };
    const now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const isOpen = (m) => m.date && m.open !== false && dayOf(m.date) >= today && (!m.deadline || dayOf(m.deadline) >= today);
    const uniName = (m) => { const c = uniOf(m); return c ? c.short : { ar: m.university, en: m.university }; };
    const titleOf = (m) => {
      const u = uniName(m);
      return { ar: (m.title && m.title.ar) || `${TEXT.meetupDefault.ar} ${u.ar}`, en: (m.title && m.title.en) || `${TEXT.meetupDefault.en} ${u.en || u.ar}`, he: (m.title && m.title.he) || `${TEXT.meetupDefault.he} ${u.he || u.en || u.ar}` };
    };
    const fmt = (d, opts) => ({ ar: dayOf(d).toLocaleDateString("ar-PS-u-nu-latn", opts), en: dayOf(d).toLocaleDateString("en-GB", opts), he: dayOf(d).toLocaleDateString("he-IL", opts) });
    const join = (parts, sep) => ({ ar: parts.map((x) => (typeof x === "object" ? x.ar : x)).filter(Boolean).join(sep), en: parts.map((x) => (typeof x === "object" ? x.en || x.ar : x)).filter(Boolean).join(sep), he: parts.map((x) => (typeof x === "object" ? x.he || x.en || x.ar : x)).filter(Boolean).join(sep) });

    const id = new URLSearchParams(location.search).get("m");
    const m = meetups.find((x) => idOf(x) === id && isOpen(x));
    if (!m) {
      const open = meetups.filter(isOpen).sort((a, b) => a.date.localeCompare(b.date));
      document.getElementById("formKicker").innerHTML = bi(F.kicker);
      document.getElementById("formTitle").innerHTML = bi(F.title);
      document.getElementById("formIntro").innerHTML = bi(TEXT.meetupClosed);
      root.innerHTML = open.length
        ? `<p>${bi(TEXT.meetupOthers)}</p><div class="actions">${open.map((x) => `<a class="btn btn-ghost" href="meetup.html?m=${esc(idOf(x))}">${bi(join([titleOf(x), fmt(x.date, { day: "numeric", month: "long" })], " · "))}</a>`).join("")}</div>`
        : `<p class="muted">${bi(TEXT.meetupNone)}</p><a class="btn btn-primary" href="program.html?p=communities">${bi({ ar: "عن اللقاءات المحلية", en: "About local meetups", he: "על המפגשים המקומיים" })}</a>`;
      return null;
    }

    const title = titleOf(m);
    F.title = title;
    if (m.description && (m.description.ar || m.description.en)) F.intro = { ar: m.description.ar || m.description.en, en: m.description.en || m.description.ar, he: m.description.he || "" };
    // The single Google Form has text questions that each meetup turns into the right choices:
    // meetup code (filled in), university, how they attend, food, and an optional poll.
    // The values sent are Arabic, because the Apps Script reads them (keep them in sync with Code.gs).
    const opt = (o) => ({ value: o.ar || o.en, ar: o.ar || o.en, en: o.en || o.ar, he: o.he || "" });
    const food = (m.food || []).filter((o) => o && (o.ar || o.en));
    const host = uniName(m);
    const attend = [{ value: "وجاهيًا", ar: "وجاهيًا", en: "In person", he: "פרונטלית" }];
    if (m.entryPermit) attend.push({ value: "وجاهيًا وأحتاج إذن دخول", ar: `وجاهيًا، وأحتاج إذن دخول إلى ${host.ar}`, en: `In person, and I need an entry permit to ${host.en || host.ar}`, he: `פרונטלית, וצריך/ה אישור כניסה ל${host.he || host.en || host.ar}` });
    if (m.mode === "hybrid") attend.push({ value: "عبر Zoom", ar: "عبر Zoom", en: "On Zoom", he: "בזום" });
    const pollOpts = ((m.poll && m.poll.options) || []).filter((o) => o && (o.ar || o.en));
    F.groups.forEach((g) => {
      g.fields = g.fields.filter((f) => {
        if (/رمز اللقاء|meetup code/i.test(f.ar)) { f.fixed = id; return true; }
        if (/المؤسسة|institution/i.test(f.ar)) {
          f.type = "select"; f.required = true;
          f.options = communities.map((c) => ({ value: c.name.ar, ar: c.name.ar, en: c.name.en || c.name.ar, he: c.name.he || "" }))
            .concat([{ value: "مؤسسة أخرى", ar: "مؤسسة أخرى", en: "Another institution", he: "מוסד אחר" }]);
          return true;
        }
        if (/كيف ستحضر|attend/i.test(f.ar)) {
          if (m.mode === "online") { f.fixed = "عبر Zoom"; return true; }
          if (attend.length === 1) { f.fixed = attend[0].value; return true; }
          f.type = "radio"; f.required = true; f.hint = null; f.options = attend;
          return true;
        }
        if (/الطعام|طعام|food/i.test(f.ar)) {
          // foodMode: "none" | "single" (one meal, yes or no) | "choices" (pick one, each with its own price)
          const mode = m.foodMode || (food.length ? "choices" : "none");
          if (mode === "none" || !food.length) return false;
          const money = (p) => { p = String(p || "").trim(); return !p ? "" : /[^\d.,\s]/.test(p) ? p : `${p} ₪`; };
          const priced = (o) => { const x = opt(o), pr = money(o.price); return pr ? { ...x, ar: `${x.ar} (${pr})`, en: `${x.en} (${pr})`, he: x.he ? `${x.he} (${pr})` : "" } : x; };
          f.type = "radio"; f.required = true;
          f.hint = m.foodNote && (m.foodNote.ar || m.foodNote.en) ? m.foodNote : null;
          if (mode === "single") {
            const meal = priced(food[0]);
            f.options = [{ value: opt(food[0]).value, ar: `نعم: ${meal.ar}`, en: `Yes: ${meal.en}`, he: meal.he ? `כן: ${meal.he}` : `Yes: ${meal.en}` },
              { value: "بدون طعام", ar: "لا، بدون طعام", en: "No, no food for me", he: "לא, בלי אוכל" }];
          } else {
            f.options = food.map(priced).concat([{ value: "بدون طعام", ar: "بدون طعام", en: "No food for me", he: "בלי אוכל" }]);
          }
          return true;
        }
        if (/تصويت|poll/i.test(f.ar)) {
          if (!pollOpts.length) return false;
          const q = m.poll.question && (m.poll.question.ar || m.poll.question.en) ? m.poll.question : { ar: "تصويت", en: "Poll" };
          Object.assign(f, { type: "checkbox", required: false, joinValues: true, hint: null, ar: q.ar || q.en, en: q.en || q.ar, he: q.he || "", options: pollOpts.map(opt) });
          return true;
        }
        return true;
      });
    });
    // with a choice of Zoom, the food question shows only to those who come in person
    const fields = F.groups.flatMap((g) => g.fields);
    const how = fields.find((f) => /كيف ستحضر|attend/i.test(f.ar) && f.type === "radio");
    const meal = fields.find((f) => /الطعام|طعام|food/i.test(f.ar) && f.type === "radio");
    if (how && meal && how.options.some((o) => o.value === "عبر Zoom")) meal.showIf = { id: how.id, value: how.options.filter((o) => o.value !== "عبر Zoom").map((o) => o.value) };
    F.groups = F.groups.filter((g) => g.fields.length);

    const when = join([fmt(m.date, { weekday: "long", day: "numeric", month: "long", year: "numeric" }), [m.start, m.end].filter(Boolean).join("–")], " · ");
    const where = m.mode === "online" ? join([uniName(m), TEXT.zoomOnly], " · ") : join([uniName(m), m.place, ...(m.mode === "hybrid" ? [TEXT.zoomToo] : [])], " · ");
    // Google Calendar "add event" link (Israel time)
    const stamp = (t) => `${m.date.replace(/-/g, "")}T${(t || "00:00").replace(":", "")}00`;
    const cal = new URLSearchParams({ action: "TEMPLATE", text: title.ar, ctz: "Asia/Jerusalem", location: where.ar, details: "https://sanad-community.github.io/meetup.html?m=" + id });
    const next = dayOf(m.date); next.setDate(next.getDate() + 1);
    const allDayEnd = `${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, "0")}${String(next.getDate()).padStart(2, "0")}`;
    cal.set("dates", m.start ? `${stamp(m.start)}/${stamp(m.end || m.start)}` : `${m.date.replace(/-/g, "")}/${allDayEnd}`);
    return {
      calendarUrl: `https://calendar.google.com/calendar/render?${cal}`,
      payUrl: /^https?:\/\//.test(m.paymentLink || "") ? m.paymentLink : "",
      infoHtml: `<div class="meetup-details">
        <p><strong>${bi(TEXT.when)}</strong> ${bi(when)}</p>
        <p><strong>${bi(TEXT.where)}</strong> ${bi(where)}</p>
        ${m.price ? `<p><strong>${bi(TEXT.fee)}</strong> ${esc(/[^\d.,\s]/.test(String(m.price)) ? m.price : m.price + " ₪")}</p>` : ""}
        ${m.deadline ? `<p><strong>${bi(TEXT.deadline)}</strong> ${bi(fmt(m.deadline, { day: "numeric", month: "long" }))}</p>` : ""}
      </div>`,
    };
  }
})();
