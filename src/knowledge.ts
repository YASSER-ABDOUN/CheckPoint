import { t } from "./locale";
export const edition = "0.3.1";
export const articles = [
  [
    "New Checkpoint",
    "save capture slot checkpoint sauvegarde créer créer حفظ نقطة",
    "Capture",
    "Choose New Checkpoint. Review each category, choose Next, name your checkpoint and pick a free numbered slot. Save changes in other apps first.",
    "Créez un point, vérifiez chaque catégorie, puis choisissez Suivant. Nommez le point et choisissez un emplacement libre. Enregistrez d’abord vos documents.",
    "أنشئ نقطة حفظ وراجع الفئات ثم اختر التالي. سمّ النقطة واختر خانة شاغرة. احفظ تغييرات المستندات أولا.",
  ],
  [
    "Auto save",
    "automatic auto missing quick sleep CP-301 CP-302 automatique تلقائي",
    "Auto save",
    "Approve categories, set project roots or app names, and choose an interval. Check pause, privacy and exclusions. Unchanged captures are skipped. CP-301 means no eligible items. For CP-302 check storage and retry with a guided save.",
    "Validez les catégories et définissez les dossiers ou applications du projet et la fréquence. Vérifiez pause, confidentialité et exclusions. CP-301 indique une sélection vide. Les doublons sont ignorés. Pour CP-302, vérifiez le stockage puis enregistrez manuellement.",
    "وافق على الفئات وحدد مجلدات المشروع أو تطبيقاته والفاصل الزمني. تحقق من الإيقاف والخصوصية والاستثناءات. يتجاهل التطبيق النسخ المكررة. يشير CP-301 إلى عدم وجود عناصر مطابقة. عند CP-302 تحقق من التخزين واحفظ يدويا.",
  ],
  [
    "Application updated",
    "brave.exe brave updated changed identity publisher approval update hash signature changé éditeur تحديث تغير هوية موافقة",
    "Restore",
    "A different executable hash blocks launch. A browser update can explain it, but cannot prove safety. In Restore, review both paths, publishers and SHA-256 values. Locate the installed copy or select its open window. Skip it if uncertain.",
    "Un changement d’empreinte bloque le lancement. Une mise à jour peut l’expliquer sans garantir la sécurité. Dans Restaurer, vérifiez chemins, éditeurs et empreintes. Localisez la copie installée ou sa fenêtre. En cas de doute, ignorez-la.",
    "تغيّر البصمة يوقف التشغيل. قد يكون السبب تحديث المتصفح لكن ذلك لا يضمن الأمان. راجع المسارين والناشرين والبصمتين عند الاستعادة. حدد النسخة المثبتة أو نافذتها وتخطها عند الشك.",
  ],
  [
    "Launch requested",
    "CP-203 CP-204 CP-205 claude launch failed open slow monitor window démarrage fenêtre تشغيل نافذة شاشة",
    "Restore",
    "CP-203 records a Windows activation error. Check the operation and OS code. Try opening the app manually and re-link its window. CP-204 means no verified window before timeout. Check the tray before retrying. CP-205 means placement could not be verified. Try adaptive layout.",
    "CP-203 indique une erreur Windows. Consultez le code, ouvrez l’application et associez sa fenêtre. CP-204 signale une fenêtre non détectée à temps. Vérifiez la zone de notification. CP-205 signale un placement incertain. Essayez le mode adaptatif.",
    "يعني CP-203 خطأ تشغيل في ويندوز. راجع الرمز وافتح التطبيق يدويا واربط نافذته. يشير CP-204 إلى انتهاء المهلة من دون نافذة مؤكدة. افحص شريط النظام قبل إعادة المحاولة. عند CP-205 جرب التخطيط التكيفي.",
  ],
  [
    "Integrations",
    "browser brave chrome edge extension connect tabs transfer expired navigateur onglets متصفح إضافة تبويبات",
    "Integrations",
    "Load extensions/browser unpacked in the intended profile, enable tabs and register its ID under the correct browser. Test connection, select regular tabs and send them. Refresh capture within 15 minutes. For restore, review the pending transfer in that profile within 10 minutes.",
    "Chargez extensions/browser en mode développeur dans le profil voulu. Activez les onglets, inscrivez l’identifiant, testez la connexion puis envoyez la sélection. Actualisez sous 15 minutes. Validez la restauration dans ce profil sous 10 minutes.",
    "حمّل extensions/browser في الملف الشخصي المطلوب. فعّل التبويبات وسجّل المعرف للمتصفح الصحيح. اختبر الاتصال وأرسل التحديد وحدّث المعاينة خلال 15 دقيقة. راجع طلب الاستعادة في نفس الملف خلال 10 دقائق.",
  ],
  [
    "Developer mode",
    "vscode vs code git branch editor terminal développeur éditeur برمجة محرر",
    "Integrations",
    "Install extensions/vscode, set checkpoint.executable and enable editor capture. Use the capture and restore commands in a trusted workspace. Save dirty files first. Git context is informational. No branch changes or terminal history.",
    "Installez extensions/vscode, indiquez checkpoint.executable et activez les éditeurs. Lancez les commandes dans un espace approuvé. Enregistrez vos fichiers. Le contexte Git est indicatif. Aucune branche ni commande n’est exécutée.",
    "ثبّت extensions/vscode واضبط checkpoint.executable وفعّل المحررات. شغّل أوامر الإضافة في مساحة موثوقة واحفظ الملفات أولا. بيانات Git للعرض فقط. لا يتم تبديل الفروع أو تسجيل الأوامر.",
  ],
  [
    "Recently Deleted",
    "recover trash deleted restore corbeille supprimé استرداد محذوفة",
    "Recently Deleted",
    "Open Recently Deleted and choose Recover. A free slot is assigned. Use Versions to recover an earlier revision into another slot.",
    "Dans la corbeille, choisissez Récupérer. Un emplacement libre est attribué. Versions permet de récupérer une révision dans un autre emplacement.",
    "افتح المحذوفات واختر الاسترداد. يخصص التطبيق خانة شاغرة. لاسترداد إصدار سابق في خانة أخرى افتح الإصدارات.",
  ],
  [
    "Storage",
    "PC move backup machine portable windows storage usage CP-101 CP-102 CP-303 ordinateur stockage sauvegarde نقل تخزين نسخة",
    "Storage",
    "Local SQLite copies need the original Windows credentials. Before moving PCs, export an encrypted portable archive. Keep documents separately. Preview recovery and re-link resources locally. Reduce rolling retention to save space. For CP-101/102 keep the damaged copy and use a verified backup. For CP-303 check free space.",
    "Les copies SQLite nécessitent le compte Windows d’origine. Avant de changer de PC, exportez une archive chiffrée. Copiez les documents séparément. Vérifiez l’aperçu puis réassociez les éléments. Réduisez la rétention. CP-101/102 indique des données à conserver pour récupération. Pour CP-303 vérifiez l’espace.",
    "النسخة المحلية مرتبطة بحساب ويندوز الأصلي. قبل الانتقال صدّر أرشيفا مشفرا وانسخ المستندات منفصلة. راجع المعاينة وأعد ربط الموارد. قلل عدد النسخ لتوفير المساحة. عند CP-101/102 احتفظ بالنسخة التالفة واستعمل نسخة موثوقة. عند CP-303 تحقق من المساحة.",
  ],
  [
    "Privacy",
    "privacy collect security data dpapi thumbnail confidential données confidentialité خصوصية بيانات",
    "Privacy",
    "SQLite stores local references, notes and optional previews protected by Windows DPAPI. Exclude private apps and paths before scanning. Unlocked Windows sessions can read saved data. Offline help sends nothing.",
    "SQLite conserve références, notes et aperçus facultatifs sous DPAPI. Excluez les applications et chemins privés avant analyse. Une session déverrouillée peut lire les données. L’aide hors ligne ne transmet rien.",
    "يخزن SQLite المراجع والملاحظات والمعاينات الاختيارية محليا بحماية DPAPI. استبعد التطبيقات والمسارات الخاصة قبل الفحص. يمكن للجلسة المفتوحة قراءة البيانات. المساعدة المحلية لا ترسل شيئا.",
  ],
  [
    "Missing resources",
    "missing disconnected locate file path folder moved introuvable dossier مفقود مسار قرص",
    "Restore",
    "Reconnect external drives and run the preview again. Choose Locate, check the replacement, then use it once or explicitly save the change. Protected saves allow temporary repairs. Skip unavailable items.",
    "Reconnectez les disques et relancez l’aperçu. Localisez la ressource, vérifiez-la puis choisissez une réparation temporaire ou permanente. Les points protégés acceptent la réparation temporaire.",
    "أعد توصيل الأقراص ثم افتح المعاينة. حدد موقع البديل وراجعه ثم استخدمه مرة أو احفظ التعديل صراحة. تسمح النقاط المحمية بالإصلاح المؤقت.",
  ],
  [
    "AI Assistant",
    "ollama openai assistant error CP-401 CP-402 CP-403 CP-404 CP-405 CP-406 مساعد",
    "AI Assistant",
    "Offline search stays available. Check connectivity (401), API key (402), rate limits (403), selected model (404) or expired consent (405). Retry an interrupted or empty response (406). Verify every suggestion.",
    "La recherche locale reste disponible. Vérifiez la connexion (401), la clé (402), les limites (403), le modèle (404) ou l’accord expiré (405). Réessayez si la réponse est vide (406). Vérifiez les conseils.",
    "البحث المحلي متاح دائما. تحقق من الاتصال (401) والمفتاح (402) والحدود (403) والنموذج (404) وانتهاء الموافقة (405). أعد المحاولة للرد الفارغ أو المتقطع (406). راجع النصائح.",
  ],
].map(([title, terms, section, en, fr, ar]) => ({
  title,
  terms,
  section,
  body: (lang: string) => (lang === "ar" ? ar : lang === "fr" ? fr : en),
}));

const normalize = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\p{M}ـ]/gu, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/ى/g, "ي")
    .toLowerCase();
const synonyms: Record<string, string> = {
  recover: "restore",
  restore: "restore",
  استرجاع: "استعادة",
  رجع: "استعادة",
  sauver: "sauvegarde",
  backup: "backup",
  revit: "cp-205",
  position: "cp-205",
  claude: "cp-203",
  geometry: "cp-205",
  متصفح: "browser",
  onglets: "browser",
  مساحة: "storage",
};
function near(word: string, token: string) {
  if (word.length < 4 || Math.abs(word.length - token.length) > 1) return false;
  let i = 0,
    j = 0,
    edits = 0;
  while (i < word.length && j < token.length) {
    if (word[i] === token[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (word.length >= token.length) i++;
    if (token.length >= word.length) j++;
  }
  return edits + word.length - i + token.length - j <= 1;
}
const split = (s: string) =>
  normalize(s)
    .split(/[^\p{L}\d-]+/u)
    .filter(
      (w) =>
        w.length > 2 &&
        !["how", "can", "the", "why", "does", "une", "les", "كيف"].includes(w),
    );
export function retrieve(q: string) {
  const words = split(q)
    .slice(0, 24)
    .flatMap((w) => (synonyms[w] ? [w, synonyms[w]] : [w]));
  return articles
    .map((a) => {
      const title = normalize(a.title + " " + t(a.title)),
        terms = normalize(a.terms),
        body = normalize(["en", "fr", "ar"].map(a.body).join(" ")),
        keys = split(title + " " + terms);
      return {
        a,
        score: words.reduce(
          (n, w) =>
            n +
            (w.startsWith("cp-") && terms.includes(w)
              ? 50
              : title.includes(w)
                ? 12
                : terms.includes(w)
                  ? 8
                  : body.includes(w)
                    ? 3
                    : keys.some((k) => near(w, k))
                      ? 2
                      : 0),
          q === t(a.title) ? 30 : 0,
        ),
      };
    })
    .sort((a, b) => b.score - a.score)
    .filter((r) => r.score || !q.trim())
    .map((r) => r.a);
}
