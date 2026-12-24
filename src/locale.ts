import { get } from "./store";
import { strings, english } from "./strings";
strings.Availability = ["Disponibilité", "التوفر"];
strings["Choose a local path"] = [
  "Choisissez un chemin local",
  "اختر مسارًا محليًا",
];
strings["Unsupported file type"] = [
  "Type de fichier non pris en charge",
  "نوع الملف غير مدعوم",
];
strings["Map this app to an open local window"] = [
  "Associez une fenêtre locale ouverte",
  "اربط التطبيق بنافذة محلية مفتوحة",
];
strings["This item is excluded"] = ["Élément exclu", "عنصر مستبعد"];
strings["Wrong password or damaged checkpoint"] = [
  "Phrase secrète incorrecte ou point endommagé",
  "عبارة المرور خاطئة أو نقطة الحفظ تالفة",
];
strings["Unknown checkpoint format"] = ["Format inconnu", "تنسيق غير معروف"];
strings["Enter the unpacked extension ID"] = [
  "Saisissez l’identifiant de l’extension",
  "أدخل معرف الإضافة",
];
strings["Invalid settings"] = ["Paramètres incorrects", "الإعدادات غير صالحة"];
strings["Layers"] = ["Calques", "طبقات"];
strings["BookOpen"] = ["Livre", "كتاب"];
strings["Briefcase"] = ["Mallette", "حقيبة"];
strings["Code2"] = ["Code", "برمجة"];
strings["Palette"] = ["Palette", "لوحة ألوان"];
strings["Folder"] = ["Dossier", "مجلد"];
export function t(label: string) {
  const lang = get().lib?.prefs.lang;
  return lang === "en" || !lang
    ? (english[label] ?? label)
    : (strings[label]?.[lang === "ar" ? 1 : 0] ?? label);
}
