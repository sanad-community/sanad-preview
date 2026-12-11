/*
  SANAD member directory (members.html) and member account (account.html).
  Data, logins and photos live in Supabase (see supabase/schema.sql for tables and access rules).
  The key below is the public "publishable" key: it is meant to be in the website. Access is
  controlled by the database rules, so a member can only change their own profile.
*/
(async function () {
  const SUPABASE_URL = "https://mcsykbnppqvstavcrrzd.supabase.co";
  const SUPABASE_KEY = "sb_publishable__mkK7bbpu4SJ5B1R8_tRig_SVBFyhir";
  const root = document.getElementById("membersApp");
  if (!root || !window.supabase) return;
  // Hidden until switched on in data/site.json (or its opening date); ?preview=1 lets the team test it meanwhile
  const preview = new URLSearchParams(location.search).has("preview");
  if (!preview) {
    let md = {};
    try { md = (await (await fetch("data/site.json", { cache: "no-cache" })).json()).memberDirectory || {}; } catch (e) {}
    const open = md.enabled || (md.openOn && new Date() >= new Date(md.openOn + "T00:00:00"));
    if (!open) {
      const soon = { ar: "دليل أعضاء سند قادم قريبًا 🌿", en: "The SANAD member directory is coming soon 🌿" };
      const soonText = { ar: "نعمل على مساحة يتعرّف فيها أعضاء سند على بعضهم البعض. تابعونا!", en: "We're building a space for SANAD members to find each other. Stay tuned!" };
      const lang = document.documentElement.lang === "ar" ? "ar" : "en";
      document.getElementById("membersTitle").textContent = soon[lang];
      document.getElementById("membersIntro").textContent = soonText[lang];
      root.innerHTML = '<a class="btn btn-primary" href="index.html">' + (lang === "en" ? "Back to home" : "العودة إلى الرئيسية") + "</a>";
      return;
    }
  }
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const mode = root.dataset.mode; // "directory" | "account" | "admin"

  // ---------- text ----------
  const T = {
    dirTitle: { ar: "دليل أعضاء سند", en: "SANAD member directory" },
    dirIntro: { ar: "تعرّفوا على الباحثات والباحثين في مجتمع سند، وابحثوا حسب المجال أو الجامعة أو المرحلة الأكاديمية.", en: "Meet the researchers of the SANAD community and search by field, university or academic stage." },
    accTitle: { ar: "حسابي", en: "My account" },
    accIntro: { ar: "سجّلوا الدخول برمز يصل إلى بريدكم الإلكتروني، ثم أنشئوا ملفكم في دليل الأعضاء أو عدّلوه.", en: "Sign in with a code sent to your email, then create or edit your profile in the member directory." },
    search: { ar: "ابحثوا بالاسم أو المجال أو الاهتمامات…", en: "Search by name, field or interests…" },
    allUnis: { ar: "كل الجامعات", en: "All universities" },
    allStages: { ar: "كل المراحل", en: "All stages" },
    count: { ar: "عضوًا وعضوة", en: "members" },
    none: { ar: "لا توجد نتائج.", en: "No results." },
    empty: { ar: "لا توجد ملفات منشورة بعد. كونوا أول من ينضم!", en: "No profiles yet. Be the first to join!" },
    myHidden: { ar: "ملفكم لا يظهر هنا لأنه مخفي. يمكنكم جعله عامًّا من «ملفي».", en: "Your profile isn't shown here because it's hidden. You can make it public in My profile." },
    myPending: { ar: "ملفكم قيد المراجعة، وسيظهر هنا بعد موافقة فريق سند.", en: "Your profile is under review and will appear here once approved." },
    myAccount: { ar: "حسابي", en: "My account" },
    joinDir: { ar: "أضيفوا ملفكم", en: "Add your profile" },
    membersOnly: { ar: "الدليل لأعضاء مجتمع سند فقط، أي لمن سجّل في استمارة الانضمام. ادخلوا بنفس البريد الذي سجّلتم به.", en: "The directory is only for SANAD members, meaning people who filled in the join form. Sign in with the email you registered with.", he: "המדריך מיועד לחברי סנד בלבד, כלומר למי שמילאו את טופס ההצטרפות. היכנסו עם האימייל שנרשמתם איתו." },
    dirMembersOnly: { ar: "إضافة ملف إلى الدليل لأعضاء مجتمع سند فقط، أي لمن سجّل في استمارة الانضمام.", en: "Adding a profile is only for SANAD members, meaning people who filled in the join form.", he: "הוספת פרופיל למדריך מיועדת לחברי סנד בלבד, כלומר למי שמילאו את טופס ההצטרפות." },
    notJoined: { ar: "لم تسجّلوا بعد؟", en: "Not registered yet?", he: "עוד לא נרשמתם?" },
    joinForm: { ar: "استمارة الانضمام إلى سند", en: "SANAD join form", he: "טופס ההצטרפות לסנד" },
    email: { ar: "البريد الإلكتروني", en: "Email" },
    sendCode: { ar: "أرسلوا لي رمز الدخول", en: "Send me a sign-in code" },
    codeSent: { ar: "أرسلنا رمزًا من 6 أرقام إلى", en: "We sent a 6-digit code to" },
    orLink: { ar: "إن وصلكم رابط بدل الرمز، اضغطوا عليه وستعودون إلى هنا مسجّلين الدخول.", en: "If you received a link instead of a code, click it and you'll come back here signed in." },
    code: { ar: "رمز الدخول", en: "Sign-in code" },
    verify: { ar: "دخول", en: "Sign in" },
    otherEmail: { ar: "استخدام بريد آخر", en: "Use another email" },
    resend: { ar: "إعادة إرسال الرمز", en: "Resend code" },
    signOut: { ar: "تسجيل الخروج", en: "Sign out" },
    signedInAs: { ar: "مسجّل/ة الدخول بـ", en: "Signed in as" },
    createTitle: { ar: "إنشاء ملفي", en: "Create my profile" },
    editTitle: { ar: "ملفي", en: "My profile" },
    statusPending: { ar: "ملفكم قيد المراجعة، وسيظهر في الدليل بعد موافقة فريق سند.", en: "Your profile is under review and will appear in the directory once approved." },
    statusApproved: { ar: "ملفكم موافَق عليه.", en: "Your profile is approved." },
    viewDir: { ar: "عرض الدليل", en: "View directory" },
    nameAr: { ar: "الاسم بالعربية", en: "Name in Arabic" },
    nameEn: { ar: "الاسم بالإنجليزية", en: "Name in English" },
    university: { ar: "الجامعة / المؤسسة", en: "University / institution" },
    uniOther: { ar: "اسم المؤسسة", en: "Institution name" },
    stage: { ar: "المرحلة الأكاديمية", en: "Academic stage" },
    field: { ar: "التخصص بالتحديد (مثلًا: علم الأعصاب)", en: "Specialization (e.g. neuroscience)", he: "התמחות (למשל: מדעי המוח)" },
    interests: { ar: "اهتمامات بحثية (افصلوها بفواصل)", en: "Research interests (comma separated)" },
    bio: { ar: "نبذة قصيرة", en: "Short bio" },
    photo: { ar: "صورة شخصية", en: "Profile photo" },
    photoHint: { ar: "تُقصّ تلقائيًا إلى مربّع.", en: "Cropped to a square automatically." },
    choosePhoto: { ar: "اختيار صورة", en: "Choose photo" },
    linkedin: { ar: "رابط لينكدإن", en: "LinkedIn link" },
    website: { ar: "موقع شخصي", en: "Personal website" },
    scholar: { ar: "رابط Google Scholar", en: "Google Scholar link" },
    cv: { ar: "رابط للسيرة الذاتية (CV)", en: "Link to your CV" },
    contactTitle: { ar: "أزرار التواصل في ملفي", en: "Contact buttons on my profile" },
    contactHint: { ar: "كلها اختيارية. ما تكتبونه هنا يظهر لكل من يزور الدليل إذا كان ملفكم عامًا، فامسحوا ما لا تريدون نشره.", en: "All optional. Whatever you fill in here is shown to everyone who visits the directory if your profile is public, so clear anything you don't want published." },
    prefilled: { ar: "عبّأنا البريد والهاتف من استمارة الانضمام. راجعوهما قبل الحفظ.", en: "We filled in the email and phone from your join form. Check them before saving." },
    phone: { ar: "رقم هاتف (زرّ واتساب)", en: "Phone (WhatsApp button)" },
    instagram: { ar: "حساب إنستغرام", en: "Instagram account" },
    btnEmail: { ar: "البريد", en: "Email" },
    btnWhatsApp: { ar: "واتساب", en: "WhatsApp" },
    btnCall: { ar: "اتصال", en: "Call" },
    fieldArea: { ar: "المجال", en: "Field", he: "תחום" },
    allAreas: { ar: "كل المجالات", en: "All fields", he: "כל התחומים" },
    allOf: { ar: "كل", en: "All of", he: "כל" },
    areaSearch: { ar: "🔍 ابحثوا عن مجالكم، مثلًا: أعصاب، برمجة، صيدلة", en: "🔍 Search for your field, e.g. neuroscience, coding, pharmacy", he: "🔍 חפשו את התחום, למשל: מוח, תוכנה, רוקחות" },
    areaNone: { ar: "لم نجد مجالًا بهذا الاسم. اختاروا الأقرب، أو «مجال آخر».", en: "No field by that name. Pick the closest, or \"Another field\".", he: "לא מצאנו תחום בשם הזה. בחרו את הקרוב ביותר, או \"תחום אחר\"." },
    volunteer: { ar: "متطوّع/ة في سند", en: "SANAD volunteer", he: "מתנדב/ת בסנד" },
    copyLink: { ar: "نسخ رابط الملف", en: "Copy profile link", he: "העתקת קישור לפרופיל" },
    copied: { ar: "نُسخ الرابط ✓", en: "Link copied ✓", he: "הקישור הועתק ✓" },
    myLink: { ar: "رابط ملفك للمشاركة:", en: "Your profile link to share:", he: "הקישור לפרופיל שלך:" },
    cvHint: { ar: "مثلًا ملف PDF في Google Drive، بمشاركة «كل من لديه الرابط».", en: "For example a PDF on Google Drive, shared with \"anyone with the link\"." },
    cvBtn: { ar: "السيرة الذاتية (CV)", en: "CV" },
    degrees: { ar: "الخلفية الأكاديمية", en: "Academic background" },
    degreesHint: { ar: "أين درستم كل لقب؟ مثلًا: التخنيون، هندسة كهربائية. اتركوا فارغًا ما لا ينطبق.", en: "Where did you do each degree? For example: Technion, electrical engineering. Leave empty what doesn't apply." },
    degreeBa: { ar: "اللقب الأول", en: "Bachelor's" },
    degreeMa: { ar: "اللقب الثاني", en: "Master's" },
    degreePhd: { ar: "اللقب الثالث (الدكتوراه)", en: "PhD" },
    contactEmail: { ar: "بريد للتواصل (يظهر في ملفك)", en: "Contact email (shown on your profile)" },
    visibility: { ar: "ظهور ملفي", en: "My profile is" },
    visHidden: { ar: "مخفي: لا يظهر لأحد", en: "Hidden: not shown to anyone" },
    visPublic: { ar: "عام: يظهر في دليل الأعضاء على موقع سند", en: "Public: shown in the members directory on the SANAD site" },
    consent: { ar: "أوافق على نشر هذه المعلومات في دليل أعضاء سند إذا اخترت «عام»، وأعلم أنه يمكنني إخفاؤها أو تعديلها أو حذفها في أي وقت.", en: "I agree to these details being shown in the SANAD members directory if I choose Public, and know I can hide, edit or delete them at any time." },
    save: { ar: "حفظ", en: "Save" },
    saving: { ar: "جارٍ الحفظ…", en: "Saving…" },
    saved: { ar: "تم الحفظ ✓", en: "Saved ✓" },
    deleteProfile: { ar: "حذف ملفي", en: "Delete my profile" },
    confirmDelete: { ar: "هل أنتم متأكدون من حذف ملفكم من الدليل؟", en: "Delete your profile from the directory?" },
    deleted: { ar: "تم حذف ملفكم.", en: "Your profile was deleted." },
    required: { ar: "حقل مطلوب", en: "Required" },
    optional: { ar: "اختياري", en: "Optional" },
    errGeneric: { ar: "حدث خطأ. حاولوا مرة أخرى.", en: "Something went wrong. Please try again." },
    errCode: { ar: "الرمز غير صحيح أو انتهت صلاحيته.", en: "The code is wrong or has expired." },
    errEmail: { ar: "يرجى كتابة بريد إلكتروني صحيح.", en: "Please enter a valid email." },
    errConsent: { ar: "يرجى الموافقة على نشر المعلومات.", en: "Please confirm your consent." },
    errRate: { ar: "طلبات كثيرة. انتظروا قليلًا ثم حاولوا مجددًا.", en: "Too many requests. Please wait a bit and try again." },
    adminTitle: { ar: "بانتظار الموافقة", en: "Awaiting approval" },
    adminNone: { ar: "لا توجد ملفات بانتظار الموافقة.", en: "No profiles awaiting approval." },
    approve: { ar: "موافقة", en: "Approve" },
    reject: { ar: "حذف", en: "Delete" },
    manageAll: { ar: "إدارة كل الأعضاء", en: "Manage all members" },
    admTitle: { ar: "إدارة الأعضاء", en: "Manage members" },
    admIntro: { ar: "كل الملفات في مكان واحد: بحث، تعديل، موافقة، حذف وتصدير إلى Excel.", en: "Every profile in one place: search, edit, approve, delete and export to Excel." },
    admOnly: { ar: "هذه الصفحة للمسؤولين فقط.", en: "This page is for admins only." },
    admSignIn: { ar: "سجّلوا الدخول أولًا من صفحة حسابي.", en: "Please sign in first on the My account page." },
    admSearch: { ar: "ابحثوا بالاسم أو البريد أو المجال…", en: "Search by name, email or field…" },
    allStatus: { ar: "كل الحالات", en: "All statuses" },
    stApproved: { ar: "منشور", en: "Approved" },
    stPending: { ar: "بانتظار الموافقة", en: "Pending" },
    exportCsv: { ar: "تصدير إلى Excel", en: "Export to Excel" },
    colName: { ar: "الاسم", en: "Name" },
    colEmail: { ar: "بريد الدخول", en: "Sign-in email" },
    colStatus: { ar: "الحالة", en: "Status" },
    colJoined: { ar: "تاريخ الانضمام", en: "Joined" },
    edit: { ar: "تعديل", en: "Edit" },
    hide: { ar: "إخفاء", en: "Unpublish" },
    removePhoto: { ar: "حذف الصورة", en: "Remove photo" },
    published: { ar: "موافَق عليه", en: "Approved" },
    cancel: { ar: "إلغاء", en: "Cancel" },
    confirmDeleteOther: { ar: "حذف هذا الملف نهائيًا؟", en: "Delete this profile permanently?" },
    privacy: { ar: "نحفظ فقط ما تكتبونه هنا. يمكنكم تعديل ملفكم أو حذفه في أي وقت، ولا نشارك المعلومات خارج مجتمع سند.", en: "We only store what you enter here. You can edit or delete your profile anytime, and we don't share it outside SANAD." },
  };
  const STAGES = {
    bachelor: { ar: "بكالوريوس", en: "Bachelor's" }, master: { ar: "ماجستير", en: "Master's" },
    phd: { ar: "دكتوراه", en: "PhD" }, postdoc: { ar: "ما بعد الدكتوراه", en: "Postdoc" },
    faculty: { ar: "هيئة تدريسية", en: "Faculty" }, industry: { ar: "قطاع خاص / صناعة", en: "Industry" }, other: { ar: "آخر", en: "Other" },
  };
  // fields: a fixed list based on the OECD Fields of Science and Technology (FOS 2007), grouped by area,
  // so the directory can filter by them; the free-text «field» holds the exact specialization
  const AREA_GROUPS = [
    { key: "nat", label: { ar: "العلوم الطبيعية", en: "Natural sciences", he: "מדעי הטבע" }, items: {
      math: { ar: "الرياضيات", en: "Mathematics", he: "מתמטיקה" },
      cs: { ar: "علوم الحاسوب والمعلومات", en: "Computer & information sciences", he: "מדעי המחשב והמידע" },
      phys: { ar: "الفيزياء والفلك", en: "Physics & astronomy", he: "פיזיקה ואסטרונומיה" },
      chem: { ar: "الكيمياء", en: "Chemistry", he: "כימיה" },
      earth: { ar: "علوم الأرض والبيئة", en: "Earth & environmental sciences", he: "מדעי כדור הארץ והסביבה" },
      bio: { ar: "علوم الأحياء", en: "Biological sciences", he: "מדעי הביולוגיה" },
      nat_other: { ar: "علوم طبيعية أخرى", en: "Other natural sciences", he: "מדעי טבע אחרים" } } },
    { key: "eng", label: { ar: "الهندسة والتكنولوجيا", en: "Engineering & technology", he: "הנדסה וטכנולוגיה" }, items: {
      civil: { ar: "الهندسة المدنية", en: "Civil engineering", he: "הנדסה אזרחית" },
      elec: { ar: "الهندسة الكهربائية والإلكترونية", en: "Electrical & electronic engineering", he: "הנדסת חשמל ואלקטרוניקה" },
      mech: { ar: "الهندسة الميكانيكية", en: "Mechanical engineering", he: "הנדסת מכונות" },
      chemeng: { ar: "الهندسة الكيميائية", en: "Chemical engineering", he: "הנדסה כימית" },
      materials: { ar: "هندسة المواد", en: "Materials engineering", he: "הנדסת חומרים" },
      biomed: { ar: "الهندسة الطبية الحيوية", en: "Biomedical engineering", he: "הנדסה ביו־רפואית" },
      enveng: { ar: "الهندسة البيئية", en: "Environmental engineering", he: "הנדסת סביבה" },
      biotech: { ar: "التكنولوجيا الحيوية", en: "Biotechnology", he: "ביוטכנולוגיה" },
      nano: { ar: "تكنولوجيا النانو", en: "Nanotechnology", he: "ננוטכנולוגיה" },
      eng_other: { ar: "هندسة أخرى (مثلًا الصناعة والإدارة)", en: "Other engineering (e.g. industrial)", he: "הנדסה אחרת (למשל תעשייה וניהול)" } } },
    { key: "med", label: { ar: "العلوم الطبية والصحية", en: "Medical & health sciences", he: "מדעי הרפואה והבריאות" }, items: {
      basicmed: { ar: "العلوم الطبية الأساسية", en: "Basic medicine", he: "רפואה בסיסית" },
      clinical: { ar: "الطب السريري", en: "Clinical medicine", he: "רפואה קלינית" },
      health: { ar: "علوم الصحة (تمريض، صحة عامة…)", en: "Health sciences (nursing, public health…)", he: "מדעי הבריאות (סיעוד, בריאות הציבור…)" } } },
    { key: "agri", label: { ar: "العلوم الزراعية والبيطرية", en: "Agricultural & veterinary sciences", he: "חקלאות ווטרינריה" }, items: {
      agri: { ar: "الزراعة والغذاء", en: "Agriculture & food", he: "חקלאות ומזון" },
      vet: { ar: "الطب البيطري وعلوم الحيوان", en: "Veterinary & animal science", he: "וטרינריה ומדעי בעלי חיים" } } },
    { key: "soc", label: { ar: "العلوم الاجتماعية والإنسانية", en: "Social sciences & humanities", he: "מדעי החברה והרוח" }, items: {
      social: { ar: "العلوم الاجتماعية", en: "Social sciences", he: "מדעי החברה" },
      humanities: { ar: "العلوم الإنسانية", en: "Humanities", he: "מדעי הרוח" } } },
    { key: "oth", label: { ar: "أخرى", en: "Other", he: "אחר" }, items: {
      other: { ar: "مجال آخر", en: "Another field", he: "תחום אחר" } } },
  ];
  const AREAS = Object.assign({}, ...AREA_GROUPS.map((g) => g.items));
  // extra words people may type when searching for their field (Arabic, English, Hebrew)
  const AREA_WORDS = {
    math: "رياضيات احصاء إحصاء statistics math מתמטיקה סטטיסטיקה",
    cs: "حاسوب حاسب برمجة بيانات ذكاء اصطناعي تعلم الآلة سايبر شبكات computer software data ai machine learning cyber מחשב תוכנה נתונים בינה",
    phys: "فيزياء فلك بصريات كم physics astronomy astrophysics optics quantum פיזיקה אסטרונומיה",
    chem: "كيمياء chemistry כימיה",
    earth: "جيولوجيا ارض أرض مناخ محيطات طقس geology climate ocean atmosphere גיאולוגיה אקלים",
    bio: "احياء أحياء بيولوجيا اعصاب أعصاب دماغ وراثة جينات خلايا ميكروبيولوجيا نبات حيوان بيئة biology neuroscience brain genetics cell microbiology ecology ביולוגיה מוח גנטיקה",
    nat_other: "علوم اخرى أخرى other",
    civil: "مدنية بناء انشاءات إنشاءات مواصلات civil construction אזרחית",
    elec: "كهرباء كهربائية الكترونيات إلكترونيات اتصالات electrical electronics communication חשמל אלקטרוניקה",
    mech: "ميكانيكا ميكانيكية طيران فضاء mechanical aerospace aeronautics מכונות אווירונאוטיקה",
    chemeng: "كيميائية chemical engineering הנדסה כימית",
    materials: "مواد materials חומרים",
    biomed: "طبية حيوية biomedical ביו רפואית",
    enveng: "بيئية مياه environmental water סביבה מים",
    biotech: "تكنولوجيا حيوية biotech biotechnology ביוטכנולוגיה",
    nano: "نانو nano ננו",
    eng_other: "صناعة ادارة إدارة صناعية industrial management תעשייה וניהול",
    basicmed: "ادوية أدوية صيدلة صيدلانية علم الأدوية تشريح فسيولوجيا مناعة اعصاب أعصاب pharmacology pharmacy immunology physiology neuroscience רוקחות פרמקולוגיה",
    clinical: "طب طبيب جراحة سريري medicine clinical surgery doctor רפואה",
    health: "تمريض صحة عامة علاج طبيعي تغذية nursing public health physiotherapy nutrition סיעוד בריאות",
    agri: "زراعة غذاء اغذية أغذية agriculture food חקלאות מזון",
    vet: "بيطري حيوان veterinary animal וטרינריה",
    social: "علم نفس اقتصاد تربية تعليم اجتماع سياسة psychology economics education sociology פסיכולוגיה כלכלה חינוך",
    humanities: "تاريخ فلسفة لغات أدب لغة history philosophy languages literature היסטוריה פילוסופיה",
    other: "اخر آخر other אחר",
  };
  // Arabic without diacritics and with one form of alef / ta marbuta / ya, so "علوم الاحياء" finds "علوم الأحياء"
  const fold = (t) => String(t || "").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
  const areaText = (k) => fold([AREAS[k].ar, AREAS[k].en, AREAS[k].he, AREA_WORDS[k], groupOf(k) ? [groupOf(k).label.ar, groupOf(k).label.en, groupOf(k).label.he].join(" ") : ""].join(" "));
  const groupOf = (k) => AREA_GROUPS.find((g) => k in g.items);
  const areaLabel = (k) => (AREAS[k] ? L(AREAS[k]) : "");
  // a short, stable link per profile: members.html?p=<first 8 characters of the id>
  const profileLink = (p) => `${location.origin}${location.pathname.replace(/[^/]*$/, "")}members.html?p=${p.id.slice(0, 8)}`;
  const badgeHtml = (p) => ((p.badges || []).includes("volunteer") ? `<span class="md-badge">🙋 ${esc(L(T.volunteer))}</span>` : "");
  const UNIVERSITIES = ["الجامعة العبرية", "جامعة تل أبيب", "معهد وايزمان للعلوم", "التخنيون", "جامعة بن غوريون", "جامعة حيفا", "جامعة بار إيلان", "الجامعة المفتوحة", "كلية تل حاي", "جامعة خارج البلاد"];
  const OTHER = "__other__";

  const lang = () => (["en", "he"].includes(document.documentElement.lang) ? document.documentElement.lang : "ar");
  // Hebrew falls back to English, then Arabic
  const L = (o) => { if (!o) return ""; const l = lang(); return o[l] || (l !== "ar" && o.en) || o.ar; };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const joinNote = (o) => `<p class="ma-members-only">${bi(o)} ${bi(T.notJoined)} <a href="join.html">${bi(T.joinForm)}</a></p>`;
  const bi = (o) => `<span data-ar="${esc(o.ar)}" data-en="${esc(o.en)}" data-he="${esc(o.he || "")}">${esc(L(o))}</span>`;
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
  // contact button icons (line drawings in the site's style; WhatsApp in its own green so it's recognised at a glance)
  const ICONS = {
    email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5L12 13l8.5-6.5"/>',
    whatsapp: '<path d="M20.5 11.8a8.6 8.6 0 0 1-12.7 7.6L3.5 20.5l1.2-4.1a8.6 8.6 0 1 1 15.8-4.6z"/>' +
      '<path d="M9.1 8.1c.3-.4.8-.4 1 0l.8 1.7c.1.3.1.6-.2.8l-.5.5c.5 1.2 1.5 2.2 2.7 2.7l.5-.5c.2-.2.5-.3.8-.2l1.7.8c.4.2.4.7 0 1-.6.6-1.5.8-2.3.6-2.6-.6-4.6-2.6-5.2-5.2-.2-.8.1-1.6.7-2.2z" fill="currentColor" stroke="none"/>',
    phone: '<path d="M5.2 4h3.3l1.6 4.1-2.1 1.3a11.3 11.3 0 0 0 6.6 6.6l1.3-2.1 4.1 1.6v3.3a1.6 1.6 0 0 1-1.7 1.6A16.6 16.6 0 0 1 3.6 5.7 1.6 1.6 0 0 1 5.2 4z"/>',
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r=".8" fill="currentColor"/>',
    linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 10.5V17M8 7.5v.01M12 17v-6.5M12 13.5c0-1.7 1-3 2.5-3s2.5 1 2.5 3V17"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
    cv: '<path d="M7 3h7l4 4v14H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v4h4M9 12h6M9 15.5h6"/>',
  };
  const ic = (k) => `<svg class="md-ic md-ic-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
  // "@name", "name" or an instagram.com link -> https://www.instagram.com/name/
  function instaUrl(v) {
    const m = String(v || "").trim().match(/^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com\/)?@?([A-Za-z0-9._]{1,30})\/?(?:\?.*)?$/);
    return m ? `https://www.instagram.com/${m[1]}/` : "";
  }
  const safeUrl = (u) => (/^https?:\/\//i.test(u || "") ? u : u ? `https://${u}` : "");
  const name = (p) => (lang() !== "ar" && p.name_en) || p.name_ar || p.name_en || "";
  new MutationObserver(() => {
    document.querySelectorAll("#membersApp [data-ar], .members-hero [data-ar]").forEach((el) => { el.textContent = L(el.dataset); });
    document.querySelectorAll("#membersApp [data-ph-ar]").forEach((el) => { el.placeholder = el.dataset["ph" + (lang() === "ar" ? "Ar" : "En")]; });
    if (mode === "directory" && cache) drawDirectory();
    if (mode === "admin" && all) drawAdminTable();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

  const title = document.getElementById("membersTitle"), intro = document.getElementById("membersIntro");
  if (title) title.innerHTML = bi(mode === "account" ? T.accTitle : mode === "admin" ? T.admTitle : T.dirTitle);
  if (intro) intro.innerHTML = bi(mode === "account" ? T.accIntro : mode === "admin" ? T.admIntro : T.dirIntro);

  const { data: { session } } = await sb.auth.getSession();
  let user = session && session.user;

  const avatar = (p, cls) => p.photo_url
    ? `<img class="${cls}" src="${esc(p.photo_url)}" alt="" loading="lazy">`
    : `<span class="${cls} md-initial">${esc(name(p).charAt(0))}</span>`;
  const stageLabel = (s) => (STAGES[s] ? L(STAGES[s]) : "");

  // ======================================================================
  // Directory
  // ======================================================================
  let cache = null;
  let me = null;
  async function loadDirectory() {
    root.innerHTML = `<p class="muted">…</p>`;
    if (user) {
      const r = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
      me = r.data;
    }
    const { data, error } = await sb.from("profiles").select("*").eq("approved", true).eq("visibility", "public").order("name_ar");
    if (error) { root.innerHTML = `<p class="lead">${bi(T.errGeneric)}</p>`; return; }
    cache = data || [];
    root.innerHTML = `
      <div class="md-toolbar">
        <input type="search" class="md-search" data-ph-ar="${esc(T.search.ar)}" data-ph-en="${esc(T.search.en)}" placeholder="${esc(L(T.search))}">
        <select class="md-area"></select>
        <select class="md-uni"></select>
        <select class="md-stage"></select>
        <a class="btn btn-primary btn-small" href="account.html${preview ? "?preview=1" : ""}">${user ? bi(T.myAccount) : bi(T.joinDir)}</a>
      </div>
      ${user ? "" : joinNote(T.dirMembersOnly)}
      <p class="md-note"></p>
      <p class="md-count muted"></p>
      <div class="md-grid"></div>`;
    root.querySelector(".md-search").addEventListener("input", drawDirectory);
    root.querySelector(".md-uni").addEventListener("change", drawDirectory);
    root.querySelector(".md-stage").addEventListener("change", drawDirectory);
    root.querySelector(".md-area").addEventListener("change", drawDirectory);
    root.querySelector(".md-grid").addEventListener("click", (e) => {
      const card = e.target.closest(".md-card");
      if (card) openProfile(cache.find((p) => p.id === card.dataset.id));
    });
    drawDirectory();
    // a shared profile link (members.html?p=…) opens that profile
    const want = new URLSearchParams(location.search).get("p");
    if (want) openProfile(cache.find((p) => p.id.startsWith(want.toLowerCase())));
  }

  function drawDirectory() {
    if (!cache) return;
    const uniSel = root.querySelector(".md-uni"), stageSel = root.querySelector(".md-stage");
    const areaSel = root.querySelector(".md-area"), keepArea = areaSel.value;
    const used = new Set(cache.map((p) => p.field_area).filter((k) => k in AREAS));
    areaSel.innerHTML = `<option value="">${esc(L(T.allAreas))}</option>` + AREA_GROUPS.filter((g) => Object.keys(g.items).some((k) => used.has(k))).map((g) => {
      const ks = Object.keys(g.items).filter((k) => used.has(k));
      return `<optgroup label="${esc(L(g.label))}">${ks.length > 1 ? `<option value="g:${g.key}">${esc(L(T.allOf))} ${esc(L(g.label))}</option>` : ""}${ks.map((k) => `<option value="${k}">${esc(L(AREAS[k]))}</option>`).join("")}</optgroup>`;
    }).join("");
    areaSel.value = keepArea;
    areaSel.hidden = used.size < 2; // shown once there are at least two fields to choose from
    const keepUni = uniSel.value, keepStage = stageSel.value;
    const unis = [...new Set(cache.map((p) => p.university).filter(Boolean))].sort();
    uniSel.innerHTML = `<option value="">${esc(L(T.allUnis))}</option>` + unis.map((u) => `<option>${esc(u)}</option>`).join("");
    stageSel.innerHTML = `<option value="">${esc(L(T.allStages))}</option>` + Object.keys(STAGES).map((k) => `<option value="${k}">${esc(L(STAGES[k]))}</option>`).join("");
    uniSel.value = keepUni; stageSel.value = keepStage;

    const note = root.querySelector(".md-note");
    note.textContent = !me ? "" : !me.approved ? L(T.myPending) : me.visibility !== "public" ? L(T.myHidden) : "";
    note.hidden = !note.textContent;

    const q = root.querySelector(".md-search").value.trim().toLowerCase();
    const list = cache.filter((p) =>
      (!uniSel.value || p.university === uniSel.value) &&
      (!stageSel.value || p.stage === stageSel.value) &&
      (!areaSel.value || (areaSel.value.startsWith("g:") ? (groupOf(p.field_area) || {}).key === areaSel.value.slice(2) : p.field_area === areaSel.value)) &&
      (!q || [p.name_ar, p.name_en, p.field, areaLabel(p.field_area), p.interests, p.university, p.degree_ba, p.degree_ma, p.degree_phd].join(" ").toLowerCase().includes(q)));
    root.querySelector(".md-count").textContent = `${list.length} ${L(T.count)}`;
    root.querySelector(".md-grid").innerHTML = list.length
      ? list.map((p) => `
        <button type="button" class="md-card" data-id="${p.id}">
          ${avatar(p, "md-photo")}
          <strong>${esc(name(p))}</strong>
          <span>${esc([stageLabel(p.stage), p.university].filter(Boolean).join(" · "))}</span>
          ${p.field || p.field_area ? `<span class="md-field">${esc(p.field || areaLabel(p.field_area))}</span>` : ""}
          ${badgeHtml(p)}
        </button>`).join("")
      : `<p class="muted">${esc(L(cache.length ? T.none : T.empty))}</p>`;
  }

  // profile details in a dialog
  const dlg = document.createElement("dialog");
  dlg.className = "md-dialog";
  document.body.appendChild(dlg);
  dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest(".md-close")) dlg.close(); });
  function openProfile(p) {
    if (!p) return;
    const interests = (p.interests || "").split(/[,،]/).map((s) => s.trim()).filter(Boolean);
    dlg.innerHTML = `
      <button type="button" class="md-close" aria-label="×">×</button>
      <div class="md-detail">
        ${avatar(p, "md-detail-photo")}
        <h2>${esc(name(p))}</h2>
        ${lang() === "ar" && p.name_en ? `<p class="muted md-alt">${esc(p.name_en)}</p>` : ""}
        ${badgeHtml(p)}
        <p class="md-meta">${esc([stageLabel(p.stage), p.university].filter(Boolean).join(" · "))}</p>
        ${p.field || p.field_area ? `<p class="md-field">${esc([areaLabel(p.field_area), p.field].filter(Boolean).join(" · "))}</p>` : ""}
        ${p.bio ? `<p class="md-bio">${esc(p.bio)}</p>` : ""}
        ${interests.length ? `<ul class="chips md-chips">${interests.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : ""}
        ${p.degree_ba || p.degree_ma || p.degree_phd ? `<div class="md-degrees"><h3>🎓 ${esc(L(T.degrees))}</h3><dl>${[["degree_phd", T.degreePhd], ["degree_ma", T.degreeMa], ["degree_ba", T.degreeBa]]
          .filter(([n]) => p[n]).map(([n, t]) => `<dt>${esc(L(t))}</dt><dd>${esc(p[n])}</dd>`).join("")}</dl></div>` : ""}
        <div class="md-links">
          ${p.cv ? `<a class="btn btn-primary btn-small" href="${esc(safeUrl(p.cv))}" target="_blank" rel="noopener">${ic("cv")}${esc(L(T.cvBtn))}</a>` : ""}
          ${/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.contact_email || "") ? `<a class="btn btn-ghost btn-small" href="mailto:${esc(p.contact_email)}" title="${esc(p.contact_email)}">${ic("email")}${esc(L(T.btnEmail))}</a>` : ""}
          ${waNumber(p.phone) ? `<a class="btn btn-ghost btn-small" href="https://wa.me/${waNumber(p.phone)}" target="_blank" rel="noopener">${ic("whatsapp")}${esc(L(T.btnWhatsApp))}</a>
          <a class="btn btn-ghost btn-small" href="tel:+${waNumber(p.phone)}">${ic("phone")}${esc(L(T.btnCall))}</a>` : ""}
          ${instaUrl(p.instagram) ? `<a class="btn btn-ghost btn-small" href="${esc(instaUrl(p.instagram))}" target="_blank" rel="noopener">${ic("instagram")}Instagram</a>` : ""}
          ${p.linkedin ? `<a class="btn btn-ghost btn-small" href="${esc(safeUrl(p.linkedin))}" target="_blank" rel="noopener">${ic("linkedin")}LinkedIn</a>` : ""}
          ${p.website ? `<a class="btn btn-ghost btn-small" href="${esc(safeUrl(p.website))}" target="_blank" rel="noopener">${ic("globe")}${esc(L(T.website))}</a>` : ""}
          ${p.scholar ? `<a class="btn btn-ghost btn-small" href="${esc(safeUrl(p.scholar))}" target="_blank" rel="noopener">Google Scholar</a>` : ""}
        </div>
        <p class="md-share"><button type="button" class="link md-copy" data-link="${esc(profileLink(p))}">🔗 ${esc(L(T.copyLink))}</button></p>
      </div>`;
    dlg.showModal();
    // the address bar shows this profile's own link while it's open
    try { history.replaceState(null, "", `?p=${p.id.slice(0, 8)}${preview ? "&preview=1" : ""}`); } catch (e) {}
  }
  dlg.addEventListener("close", () => { try { history.replaceState(null, "", preview ? "?preview=1" : location.pathname); } catch (e) {} });
  // copy a profile link (also used on «ملفي»)
  document.addEventListener("click", async (e) => {
    const b = e.target.closest(".md-copy");
    if (!b) return;
    const link = b.dataset.link;
    try { await navigator.clipboard.writeText(link); }
    catch (err) { const t = document.createElement("textarea"); t.value = link; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
    const old = b.innerHTML; b.textContent = L(T.copied); setTimeout(() => { b.innerHTML = old; }, 1800);
  });

  // ======================================================================
  // Account: sign in with an email code, then create/edit the profile
  // ======================================================================
  function drawSignIn(email) {
    root.innerHTML = `
      <div class="ma-card">
        ${joinNote(T.membersOnly)}
        <form class="ma-email" ${email ? "hidden" : ""}>
          <label class="jf-label" for="maEmail">${bi(T.email)}</label>
          <input id="maEmail" type="email" dir="ltr" autocomplete="email" required value="${esc(email || "")}">
          <button class="btn btn-primary" type="submit">${bi(T.sendCode)}</button>
          <p class="jf-error" aria-live="polite"></p>
        </form>
        <form class="ma-code" ${email ? "" : "hidden"}>
          <p>${bi(T.codeSent)} <strong dir="ltr">${esc(email || "")}</strong></p>
          <label class="jf-label" for="maCode">${bi(T.code)}</label>
          <input id="maCode" class="ma-code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="10" dir="ltr" required>
          <button class="btn btn-primary" type="submit">${bi(T.verify)}</button>
          <p class="jf-error" aria-live="polite"></p>
          <p class="jf-hint">${bi(T.orLink)}</p>
          <p class="ma-alt"><button type="button" class="ma-link ma-resend">${bi(T.resend)}</button> · <button type="button" class="ma-link ma-other">${bi(T.otherEmail)}</button></p>
        </form>
        <p class="jf-privacy">${bi(T.privacy)}</p>
      </div>`;
    const send = async (addr, errBox) => {
      // the email holds a 6-digit code (custom template) or, with Supabase's default template, a sign-in link back to this page
      const { error } = await sb.auth.signInWithOtp({ email: addr, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname + location.search } });
      if (error) { errBox.textContent = L(/rate|seconds/i.test(error.message) ? T.errRate : T.errGeneric); return false; }
      return true;
    };
    root.querySelector(".ma-email").addEventListener("submit", async (e) => {
      e.preventDefault();
      const addr = root.querySelector("#maEmail").value.trim();
      const err = e.target.querySelector(".jf-error");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) { err.textContent = L(T.errEmail); return; }
      e.target.querySelector("button").disabled = true;
      if (await send(addr, err)) drawSignIn(addr);
      else e.target.querySelector("button").disabled = false;
    });
    const codeForm = root.querySelector(".ma-code");
    codeForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = root.querySelector("#maCode").value.replace(/\D/g, "");
      const err = codeForm.querySelector(".jf-error");
      codeForm.querySelector("button[type=submit]").disabled = true;
      const { data, error } = await sb.auth.verifyOtp({ email, token, type: "email" });
      if (error) { err.textContent = L(T.errCode); codeForm.querySelector("button[type=submit]").disabled = false; return; }
      user = data.user;
      loadAccount();
    });
    codeForm.querySelector(".ma-resend").addEventListener("click", () => send(email, codeForm.querySelector(".jf-error")));
    codeForm.querySelector(".ma-other").addEventListener("click", () => drawSignIn(""));
    if (email) root.querySelector("#maCode").focus();
  }

  async function loadAccount() {
    if (!user) return drawSignIn("");
    root.innerHTML = `<p class="muted">…</p>`;
    const [{ data: profile }, { data: admin }] = await Promise.all([
      sb.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      sb.rpc("is_admin"),
    ]);
    // a new profile starts with the email and phone from the join form (or the sign-in email)
    let prefill = null;
    if (!profile) {
      let j = null;
      try { ({ data: j } = await sb.rpc("my_join_contact")); } catch (e) {}
      prefill = { contact_email: (j && j.email) || user.email || null, phone: (j && j.phone) || null };
    }
    drawProfileForm(profile, prefill);
    if (admin) drawAdmin();
  }

  // shrink + square-crop the chosen photo in the browser before upload
  function squareJpeg(file, size = 480) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(img.width, img.height);
        const c = document.createElement("canvas");
        c.width = c.height = size;
        c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error("photo"))), "image/jpeg", 0.85);
        URL.revokeObjectURL(img.src);
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }

  function drawProfileForm(p, prefill) {
    const isNew = !p;
    p = p || { visibility: "hidden", ...(prefill || {}) };
    const uniKnown = !p.university || UNIVERSITIES.includes(p.university);
    const field = (id, label, input, opt) => `<div class="jf-field${opt && opt.wide ? " jf-wide" : ""}"><label class="jf-label" for="${id}">${bi(label)}${opt && opt.required ? ' <span class="jf-req">*</span>' : ` <span class="jf-opt">(${bi(T.optional)})</span>`}</label>${input}<p class="jf-error"></p></div>`;
    root.innerHTML = `
      <div class="ma-bar">
        <span class="muted">${bi(T.signedInAs)} <strong dir="ltr">${esc(user.email)}</strong></span>
        <span class="ma-bar-actions"><a class="btn btn-ghost btn-small" href="members.html${preview ? "?preview=1" : ""}">${bi(T.viewDir)}</a><button type="button" class="btn btn-ghost btn-small ma-signout">${bi(T.signOut)}</button></span>
      </div>
      ${isNew ? "" : `<p class="ma-status ${p.approved ? "is-ok" : ""}">${bi(p.approved ? T.statusApproved : T.statusPending)}</p>`}
      ${!isNew && p.approved && p.visibility === "public" ? `<p class="ma-mylink">${bi(T.myLink)} <a href="${esc(profileLink(p))}" dir="ltr">${esc(profileLink(p).replace(/^https?:\/\//, ""))}</a> <button type="button" class="link md-copy" data-link="${esc(profileLink(p))}">${bi(T.copyLink)}</button></p>` : ""}
      <form class="jf ma-profile" novalidate>
        <section class="jf-group">
          <h2>${bi(isNew ? T.createTitle : T.editTitle)}</h2>
          <div class="ma-photo-row">
            ${avatar({ ...p, name_ar: p.name_ar || "؟" }, "ma-photo")}
            <div><label class="btn btn-ghost btn-small ma-photo-btn">${bi(T.choosePhoto)}<input type="file" accept="image/*" hidden></label><p class="jf-hint">${bi(T.photoHint)}</p></div>
          </div>
          <div class="jf-grid">
            ${field("pNameAr", T.nameAr, `<input id="pNameAr" name="name_ar" required maxlength="80" value="${esc(p.name_ar)}">`, { required: true })}
            ${field("pNameEn", T.nameEn, `<input id="pNameEn" name="name_en" maxlength="80" dir="ltr" value="${esc(p.name_en)}">`)}
            ${field("pUni", T.university, `<select id="pUni" name="uni_select" required><option value=""></option>${UNIVERSITIES.map((u) => `<option ${p.university === u ? "selected" : ""}>${esc(u)}</option>`).join("")}<option value="${OTHER}" ${!uniKnown ? "selected" : ""}>${esc(lang() === "en" ? "Other" : "أخرى")}</option></select>`, { required: true })}
            ${field("pUniOther", T.uniOther, `<input id="pUniOther" name="uni_other" maxlength="120" value="${esc(uniKnown ? "" : p.university)}">`)}
            ${field("pStage", T.stage, `<select id="pStage" name="stage" required><option value=""></option>${Object.keys(STAGES).map((k) => `<option value="${k}" ${p.stage === k ? "selected" : ""}>${esc(L(STAGES[k]))}</option>`).join("")}</select>`, { required: true })}
            ${field("pArea", T.fieldArea, `<input type="search" class="ma-area-search" aria-label="${esc(L(T.areaSearch))}" placeholder="${esc(L(T.areaSearch))}"><p class="jf-hint ma-area-none" hidden>${bi(T.areaNone)}</p><select id="pArea" name="field_area" required><option value=""></option>${AREA_GROUPS.map((g) => `<optgroup label="${esc(L(g.label))}">${Object.keys(g.items).map((k) => `<option value="${k}" ${p.field_area === k ? "selected" : ""}>${esc(L(g.items[k]))}</option>`).join("")}</optgroup>`).join("")}</select>`, { required: true })}
            ${field("pField", T.field, `<input id="pField" name="field" required maxlength="120" value="${esc(p.field)}">`, { required: true })}
            ${field("pInterests", T.interests, `<input id="pInterests" name="interests" maxlength="300" value="${esc(p.interests)}">`, { wide: true })}
            ${field("pBio", T.bio, `<textarea id="pBio" name="bio" rows="3" maxlength="600">${esc(p.bio)}</textarea>`, { wide: true })}
            ${field("pLinkedin", T.linkedin, `<input id="pLinkedin" name="linkedin" dir="ltr" maxlength="300" value="${esc(p.linkedin)}">`)}
            ${field("pWebsite", T.website, `<input id="pWebsite" name="website" dir="ltr" maxlength="300" value="${esc(p.website)}">`)}
            ${field("pScholar", T.scholar, `<input id="pScholar" name="scholar" dir="ltr" maxlength="300" value="${esc(p.scholar)}">`)}
            ${field("pCv", T.cv, `<input id="pCv" name="cv" dir="ltr" maxlength="300" value="${esc(p.cv)}"><span class="jf-hint">${bi(T.cvHint)}</span>`)}
            <fieldset class="jf-field jf-wide ma-degrees"><legend class="jf-label">${bi(T.degrees)}</legend><span class="jf-hint">${bi(T.degreesHint)}</span>
              <datalist id="uniList">${UNIVERSITIES.filter((u) => u !== "جامعة خارج البلاد").map((u) => `<option value="${esc(u)}">`).join("")}</datalist>
              ${[["degree_ba", T.degreeBa], ["degree_ma", T.degreeMa], ["degree_phd", T.degreePhd]].map(([n, t]) =>
                `<label class="ma-degree"><span>${bi(t)}</span><input name="${n}" list="uniList" maxlength="160" value="${esc(p[n])}"></label>`).join("")}
            </fieldset>
            <fieldset class="jf-field jf-wide ma-contact"><legend class="jf-label">${bi(T.contactTitle)}</legend><span class="jf-hint">${bi(T.contactHint)}</span>
              ${prefill ? `<p class="ma-prefilled">${bi(T.prefilled)}</p>` : ""}
              <div class="jf-grid">
                ${field("pContact", T.contactEmail, `<input id="pContact" name="contact_email" type="email" dir="ltr" maxlength="200" value="${esc(p.contact_email)}">`)}
                ${field("pPhone", T.phone, `<input id="pPhone" name="phone" type="tel" inputmode="tel" dir="ltr" maxlength="40" value="${esc(p.phone)}">`)}
                ${field("pInsta", T.instagram, `<input id="pInsta" name="instagram" dir="ltr" maxlength="100" placeholder="@…" value="${esc(p.instagram)}">`)}
              </div>
            </fieldset>
            <fieldset class="jf-field jf-wide"><legend class="jf-label">${bi(T.visibility)}</legend>
              <div class="jf-choices">
                <label class="jf-choice"><input type="radio" name="visibility" value="hidden" ${p.visibility !== "public" ? "checked" : ""}><span>${bi(T.visHidden)}</span></label>
                <label class="jf-choice"><input type="radio" name="visibility" value="public" ${p.visibility === "public" ? "checked" : ""}><span>${bi(T.visPublic)}</span></label>
              </div></fieldset>
            <label class="ma-consent jf-wide"><input type="checkbox" name="consent" ${isNew ? "" : "checked"}> <span>${bi(T.consent)}</span></label>
          </div>
        </section>
        <div class="jf-footer ma-footer">
          <button type="submit" class="btn btn-primary jf-submit">${bi(T.save)}</button>
          ${isNew ? "" : `<button type="button" class="btn btn-ghost ma-delete">${bi(T.deleteProfile)}</button>`}
          <p class="jf-send-error" aria-live="polite"></p>
        </div>
      </form>
      <div class="ma-admin"></div>`;

    const form = root.querySelector(".ma-profile");
    // field search: typing narrows the list; one match is chosen straight away
    const areaSel = form.querySelector("#pArea"), areaFind = form.querySelector(".ma-area-search");
    const areaAll = areaSel.innerHTML;
    areaFind.addEventListener("input", () => {
      const words = fold(areaFind.value).split(/\s+/).filter(Boolean), keep = areaSel.value;
      areaSel.innerHTML = areaAll;
      if (!words.length) { areaSel.value = keep; form.querySelector(".ma-area-none").hidden = true; return; }
      const hits = Object.keys(AREAS).filter((k) => words.every((w) => areaText(k).includes(w)));
      areaSel.querySelectorAll("option[value]").forEach((o) => { if (o.value && !hits.includes(o.value)) o.remove(); });
      areaSel.querySelectorAll("optgroup").forEach((g) => { if (!g.children.length) g.remove(); });
      areaSel.value = hits.length === 1 ? hits[0] : hits.includes(keep) ? keep : "";
      form.querySelector(".ma-area-none").hidden = hits.length > 0;
    });
    const otherBox = form.querySelector("#pUniOther").closest(".jf-field");
    const syncUni = () => { otherBox.hidden = form.uni_select.value !== OTHER; };
    form.uni_select.addEventListener("change", syncUni);
    syncUni();
    root.querySelector(".ma-signout").addEventListener("click", async () => { await sb.auth.signOut(); user = null; drawSignIn(""); });

    let photoBlob = null;
    form.querySelector('input[type="file"]').addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      photoBlob = await squareJpeg(file);
      const prev = form.querySelector(".ma-photo");
      const img = document.createElement("img");
      img.className = "ma-photo";
      img.src = URL.createObjectURL(photoBlob);
      prev.replaceWith(img);
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = form.querySelector(".jf-send-error");
      msg.textContent = "";
      let ok = true;
      form.querySelectorAll("[required]").forEach((el) => {
        const box = el.closest(".jf-field");
        const bad = !el.value.trim();
        box.classList.toggle("has-error", bad);
        box.querySelector(".jf-error").textContent = bad ? L(T.required) : "";
        if (bad) ok = false;
      });
      if (!form.consent.checked) { msg.textContent = L(T.errConsent); ok = false; }
      if (!ok) return;
      const btn = form.querySelector(".jf-submit");
      btn.disabled = true; btn.innerHTML = bi(T.saving);
      try {
        let photo_url = p.photo_url || null;
        if (photoBlob) {
          const path = `${user.id}/avatar.jpg`;
          const up = await sb.storage.from("avatars").upload(path, photoBlob, { upsert: true, contentType: "image/jpeg" });
          if (up.error) throw up.error;
          photo_url = `${sb.storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
        }
        const val = (n) => (form[n].value || "").trim() || null;
        const row = {
          id: user.id, name_ar: val("name_ar"), name_en: val("name_en"),
          university: form.uni_select.value === OTHER ? val("uni_other") : val("uni_select"),
          stage: val("stage"), field_area: val("field_area"), field: val("field"), interests: val("interests"), bio: val("bio"),
          linkedin: val("linkedin"), website: val("website"), scholar: val("scholar"), contact_email: val("contact_email"),
          cv: val("cv"), degree_ba: val("degree_ba"), degree_ma: val("degree_ma"), degree_phd: val("degree_phd"),
          phone: val("phone"), instagram: val("instagram"),
          visibility: form.visibility.value, photo_url,
        };
        let { data, error } = await sb.from("profiles").upsert(row).select().single();
        // the new columns not added in the database yet (2026-12-profile-extras.sql): save the rest
        if (error && /cv|degree_|phone|instagram|field_area/.test(error.message || "") && /column/i.test(error.message || "")) {
          ["cv", "degree_ba", "degree_ma", "degree_phd", "phone", "instagram", "field_area"].forEach((k) => delete row[k]);
          ({ data, error } = await sb.from("profiles").upsert(row).select().single());
        }
        if (error) throw error;
        drawProfileForm(data);
        root.querySelector(".jf-send-error").textContent = L(T.saved);
        loadAdminIfAny();
      } catch (err) {
        console.error(err);
        btn.disabled = false; btn.innerHTML = bi(T.save);
        // show the technical reason too, so problems can be reported precisely
        msg.textContent = `${L(T.errGeneric)} (${(err && (err.message || err.error_description || err.statusCode)) || err})`;
      }
    });

    const del = form.querySelector(".ma-delete");
    if (del) del.addEventListener("click", async () => {
      if (!confirm(L(T.confirmDelete))) return;
      await sb.storage.from("avatars").remove([`${user.id}/avatar.jpg`]);
      const { error } = await sb.from("profiles").delete().eq("id", user.id);
      if (error) { form.querySelector(".jf-send-error").textContent = L(T.errGeneric); return; }
      drawProfileForm(null);
      root.querySelector(".jf-send-error").textContent = L(T.deleted);
    });
  }

  async function loadAdminIfAny() {
    const { data: admin } = await sb.rpc("is_admin");
    if (admin) drawAdmin();
  }

  // admins: approve or delete profiles waiting for review
  async function drawAdmin() {
    const box = root.querySelector(".ma-admin");
    if (!box) return;
    const { data } = await sb.from("profiles").select("*").eq("approved", false).order("created_at");
    const list = data || [];
    box.innerHTML = `<section class="jf-group ma-admin-group"><h2>${bi(T.adminTitle)} <span class="gallery-count">${list.length}</span></h2>
      ${list.length ? list.map((p) => `
        <div class="ma-pending" data-id="${p.id}">
          ${avatar(p, "ma-pending-photo")}
          <div><strong>${esc(name(p))}</strong><span class="muted">${esc([stageLabel(p.stage), p.university, p.field].filter(Boolean).join(" · "))}</span></div>
          <span class="ma-pending-actions"><button type="button" class="btn btn-primary btn-small ma-approve">${bi(T.approve)}</button><button type="button" class="btn btn-ghost btn-small ma-reject">${bi(T.reject)}</button></span>
        </div>`).join("") : `<p class="muted">${bi(T.adminNone)}</p>`}
      </section>`;
    box.querySelectorAll(".ma-pending").forEach((row) => {
      row.querySelector(".ma-approve").addEventListener("click", async () => {
        const { error } = await sb.from("profiles").update({ approved: true }).eq("id", row.dataset.id);
        if (!error) row.remove();
      });
      row.querySelector(".ma-reject").addEventListener("click", async () => {
        if (!confirm(L(T.confirmDelete))) return;
        await sb.storage.from("avatars").remove([`${row.dataset.id}/avatar.jpg`]);
        const { error } = await sb.from("profiles").delete().eq("id", row.dataset.id);
        if (!error) row.remove();
      });
    });
  }

  // ======================================================================
  // Admin: all profiles in one table (search, filter, edit, approve, delete, export)
  // ======================================================================
  let all = null;
  let emails = {};
  async function loadAdmin() {
    if (!user) { root.innerHTML = `<p class="lead">${bi(T.admSignIn)}</p><a class="btn btn-primary" href="account.html${preview ? "?preview=1" : ""}">${bi(T.myAccount)}</a>`; return; }
    root.innerHTML = `<p class="muted">…</p>`;
    const { data: admin } = await sb.rpc("is_admin");
    if (!admin) { root.innerHTML = `<p class="lead">${bi(T.admOnly)}</p>`; return; }
    const [{ data, error }, em] = await Promise.all([
      sb.from("profiles").select("*").order("created_at", { ascending: false }),
      sb.rpc("admin_member_emails"), // optional (supabase/admin-emails.sql); without it the email column stays empty
    ]);
    if (error) { root.innerHTML = `<p class="lead">${bi(T.errGeneric)}</p>`; return; }
    all = data || [];
    emails = Object.fromEntries((em.data || []).map((r) => [r.id, r.email]));
    root.innerHTML = `
      <div class="md-toolbar">
        <input type="search" class="md-search" data-ph-ar="${esc(T.admSearch.ar)}" data-ph-en="${esc(T.admSearch.en)}" placeholder="${esc(L(T.admSearch))}">
        <select class="ad-status"></select>
        <select class="md-uni"></select>
        <select class="md-stage"></select>
        <button type="button" class="btn btn-primary btn-small ad-export">${bi(T.exportCsv)}</button>
      </div>
      <p class="md-count muted"></p>
      <div class="ad-table-wrap"><table class="ad-table">
        <thead><tr><th>${bi(T.colName)}</th><th>${bi(T.colEmail)}</th><th>${bi(T.university)}</th><th>${bi(T.stage)}</th><th>${bi(T.colStatus)}</th><th>${bi(T.colJoined)}</th><th></th></tr></thead>
        <tbody></tbody>
      </table></div>`;
    root.querySelectorAll(".md-search, .ad-status, .md-uni, .md-stage").forEach((el) => el.addEventListener(el.tagName === "INPUT" ? "input" : "change", drawAdminTable));
    root.querySelector(".ad-export").addEventListener("click", exportCsv);
    root.querySelector("tbody").addEventListener("click", onAdminAction);
    drawAdminTable();
  }

  function adminFiltered() {
    const q = root.querySelector(".md-search").value.trim().toLowerCase();
    const st = root.querySelector(".ad-status").value, uni = root.querySelector(".md-uni").value, stage = root.querySelector(".md-stage").value;
    return all.filter((p) =>
      (!st || (st === "approved") === p.approved) && (!uni || p.university === uni) && (!stage || p.stage === stage) &&
      (!q || [p.name_ar, p.name_en, emails[p.id], p.contact_email, p.field, p.interests, p.university].join(" ").toLowerCase().includes(q)));
  }

  function drawAdminTable() {
    if (!all) return;
    const keep = (sel, html) => { const el = root.querySelector(sel), v = el.value; el.innerHTML = html; el.value = v; };
    keep(".ad-status", `<option value="">${esc(L(T.allStatus))}</option><option value="approved">${esc(L(T.stApproved))}</option><option value="pending">${esc(L(T.stPending))}</option>`);
    keep(".md-uni", `<option value="">${esc(L(T.allUnis))}</option>` + [...new Set(all.map((p) => p.university).filter(Boolean))].sort().map((u) => `<option>${esc(u)}</option>`).join(""));
    keep(".md-stage", `<option value="">${esc(L(T.allStages))}</option>` + Object.keys(STAGES).map((k) => `<option value="${k}">${esc(L(STAGES[k]))}</option>`).join(""));
    const list = adminFiltered();
    root.querySelector(".md-count").textContent = `${list.length} / ${all.length}`;
    const date = (d) => new Date(d).toLocaleDateString({ ar: "ar-PS-u-nu-latn", en: "en-GB", he: "he-IL" }[lang()], { year: "numeric", month: "short", day: "numeric" });
    root.querySelector("tbody").innerHTML = list.length ? list.map((p) => `
      <tr data-id="${p.id}">
        <td><span class="ad-person">${avatar(p, "ma-pending-photo")}<span><strong>${esc(name(p))}</strong>${p.field ? `<small class="muted">${esc(p.field)}</small>` : ""}</span></span></td>
        <td dir="ltr" class="ad-email">${esc(emails[p.id] || "")}</td>
        <td>${esc(p.university || "")}</td>
        <td>${esc(stageLabel(p.stage))}</td>
        <td><span class="ad-badge ${p.approved ? "is-ok" : ""}">${esc(L(p.approved ? T.stApproved : T.stPending))}</span></td>
        <td class="ad-date">${esc(date(p.created_at))}</td>
        <td><span class="ad-actions">
          <button type="button" class="btn btn-ghost btn-small" data-act="edit">${esc(L(T.edit))}</button>
          <button type="button" class="btn ${p.approved ? "btn-ghost" : "btn-primary"} btn-small" data-act="toggle">${esc(L(p.approved ? T.hide : T.approve))}</button>
          <button type="button" class="btn btn-ghost btn-small ad-danger" data-act="delete">${esc(L(T.reject))}</button>
        </span></td>
      </tr>`).join("") : `<tr><td colspan="7" class="muted">${esc(L(all.length ? T.none : T.adminNone))}</td></tr>`;
  }

  async function onAdminAction(e) {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const p = all.find((x) => x.id === btn.closest("tr").dataset.id);
    if (btn.dataset.act === "edit") return openAdminEdit(p);
    btn.disabled = true;
    if (btn.dataset.act === "toggle") {
      const { data, error } = await sb.from("profiles").update({ approved: !p.approved }).eq("id", p.id).select().single();
      if (!error) Object.assign(p, data);
    } else if (btn.dataset.act === "delete") {
      if (!confirm(`${L(T.confirmDeleteOther)}\n${name(p)}`)) { btn.disabled = false; return; }
      await sb.storage.from("avatars").remove([`${p.id}/avatar.jpg`]);
      const { error } = await sb.from("profiles").delete().eq("id", p.id);
      if (!error) all = all.filter((x) => x.id !== p.id);
    }
    drawAdminTable();
  }

  function openAdminEdit(p) {
    const input = (n, label, attrs = "") => `<div class="jf-field"><label class="jf-label" for="ad_${n}">${bi(label)}</label><input id="ad_${n}" name="${n}" ${attrs} value="${esc(p[n])}"><p class="jf-error"></p></div>`;
    dlg.innerHTML = `
      <button type="button" class="md-close" aria-label="×">×</button>
      <form class="jf ad-edit" novalidate>
        <h2>${esc(name(p))}</h2>
        ${emails[p.id] ? `<p class="muted" dir="ltr">${esc(emails[p.id])}</p>` : ""}
        <div class="ad-edit-photo">${avatar(p, "ma-pending-photo")}${p.photo_url ? `<label class="ma-consent"><input type="checkbox" name="remove_photo"> <span>${bi(T.removePhoto)}</span></label>` : ""}</div>
        ${input("name_ar", T.nameAr, 'required maxlength="80"')}
        ${input("name_en", T.nameEn, 'maxlength="80" dir="ltr"')}
        ${input("university", T.university, 'maxlength="120"')}
        <div class="jf-field"><label class="jf-label" for="ad_stage">${bi(T.stage)}</label><select id="ad_stage" name="stage"><option value=""></option>${Object.keys(STAGES).map((k) => `<option value="${k}" ${p.stage === k ? "selected" : ""}>${esc(L(STAGES[k]))}</option>`).join("")}</select></div>
        ${input("field", T.field, 'maxlength="120"')}
        ${input("interests", T.interests, 'maxlength="300"')}
        <div class="jf-field"><label class="jf-label" for="ad_bio">${bi(T.bio)}</label><textarea id="ad_bio" name="bio" rows="3" maxlength="600">${esc(p.bio)}</textarea></div>
        ${input("linkedin", T.linkedin, 'maxlength="300" dir="ltr"')}
        ${input("website", T.website, 'maxlength="300" dir="ltr"')}
        ${input("scholar", T.scholar, 'maxlength="300" dir="ltr"')}
        ${input("contact_email", T.contactEmail, 'type="email" maxlength="200" dir="ltr"')}
        <div class="jf-field"><label class="jf-label" for="ad_vis">${bi(T.visibility)}</label><select id="ad_vis" name="visibility"><option value="hidden" ${p.visibility !== "public" ? "selected" : ""}>${esc(L(T.visHidden))}</option><option value="public" ${p.visibility === "public" ? "selected" : ""}>${esc(L(T.visPublic))}</option></select></div>
        <label class="ma-consent"><input type="checkbox" name="approved" ${p.approved ? "checked" : ""}> <span>${bi(T.published)}</span></label>
        <div class="ma-footer jf-footer">
          <button type="submit" class="btn btn-primary jf-submit">${bi(T.save)}</button>
          <button type="button" class="btn btn-ghost md-close-btn">${bi(T.cancel)}</button>
          <p class="jf-send-error" aria-live="polite"></p>
        </div>
      </form>`;
    const form = dlg.querySelector("form");
    form.querySelector(".md-close-btn").addEventListener("click", () => dlg.close());
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const msg = form.querySelector(".jf-send-error");
      if (!form.name_ar.value.trim()) { form.name_ar.closest(".jf-field").classList.add("has-error"); form.name_ar.closest(".jf-field").querySelector(".jf-error").textContent = L(T.required); return; }
      const btn = form.querySelector(".jf-submit");
      btn.disabled = true; btn.innerHTML = bi(T.saving);
      const val = (n) => (form[n].value || "").trim() || null;
      const row = {
        name_ar: val("name_ar"), name_en: val("name_en"), university: val("university"), stage: val("stage"),
        field: val("field"), interests: val("interests"), bio: val("bio"), linkedin: val("linkedin"),
        website: val("website"), scholar: val("scholar"), contact_email: val("contact_email"), visibility: form.visibility.value,
        approved: form.approved.checked,
      };
      if (form.remove_photo && form.remove_photo.checked) {
        await sb.storage.from("avatars").remove([`${p.id}/avatar.jpg`]);
        row.photo_url = null;
      }
      const { data, error } = await sb.from("profiles").update(row).eq("id", p.id).select().single();
      if (error) { btn.disabled = false; btn.innerHTML = bi(T.save); msg.textContent = `${L(T.errGeneric)} (${error.message})`; return; }
      Object.assign(p, data);
      dlg.close();
      drawAdminTable();
    });
    dlg.showModal();
  }

  // CSV that opens correctly in Excel (UTF-8 mark for Arabic; cells starting with = + - @ are neutralised)
  function exportCsv() {
    const cols = [
      ["name_ar", "Name (Arabic)"], ["name_en", "Name (English)"], ["email", "Sign-in email"], ["contact_email", "Contact email"],
      ["university", "University"], ["stage", "Stage"], ["field", "Field"], ["interests", "Interests"], ["bio", "Bio"],
      ["linkedin", "LinkedIn"], ["website", "Website"], ["scholar", "Google Scholar"], ["visibility", "Visibility"], ["approved", "Approved"], ["created_at", "Joined"],
    ];
    const cell = (v) => {
      let s = v == null ? "" : String(v);
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = adminFiltered().map((p) => cols.map(([k]) =>
      cell(k === "email" ? emails[p.id] : k === "stage" ? (STAGES[p.stage] ? STAGES[p.stage].en : p.stage) : k === "approved" ? (p.approved ? "yes" : "no") : k === "created_at" ? (p.created_at || "").slice(0, 10) : p[k])).join(","));
    const csv = "\ufeff" + [cols.map(([, h]) => cell(h)).join(","), ...rows].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    a.download = `sanad-members-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  sb.auth.onAuthStateChange((event, sess) => {
    if (mode === "admin" && event === "SIGNED_IN" && sess && !user) { user = sess.user; loadAdmin(); }
    if (mode === "account" && event === "SIGNED_IN" && sess && (!user || user.id !== sess.user.id)) { user = sess.user; loadAccount(); }
  });
  if (mode === "account") loadAccount();
  else if (mode === "admin") loadAdmin();
  else loadDirectory();
})();
