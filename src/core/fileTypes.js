// أنواع الملفات: الاسم الظاهر واللون (لبطاقات «الأوليات» والقائمة الجانبية)
const TYPES = [
  {
    exts: ["xlsx", "xls", "xlsm", "csv"],
    label: "ملف Excel",
    color: "#1d7a46",
  },
  { exts: ["docx", "doc", "rtf", "odt"], label: "ملف Word", color: "#2b5797" },
  { exts: ["pdf"], label: "ملف PDF", color: "#c0392b" },
  { exts: ["pptx", "ppt"], label: "ملف PowerPoint", color: "#c55a11" },
  {
    exts: [
      "png",
      "jpg",
      "jpeg",
      "gif",
      "bmp",
      "webp",
      "svg",
      "tif",
      "tiff",
      "heic",
    ],
    label: "صورة",
    color: "#8e44ad",
  },
  { exts: ["txt"], label: "ملف نصي", color: "#5d6d7e" },
  { exts: ["zip", "rar", "7z"], label: "ملف مضغوط", color: "#7f6000" },
  { exts: ["mp4", "avi", "mov", "mkv"], label: "فيديو", color: "#16a085" },
  { exts: ["mp3", "wav", "m4a"], label: "صوت", color: "#d35400" },
];

export function fileExt(fileName) {
  const m = String(fileName ?? "").match(/\.([A-Za-z0-9]{1,10})$/);
  return m ? m[1].toLowerCase() : "";
}

export function fileType(fileName) {
  const ext = fileExt(fileName);
  const type = TYPES.find((t) => t.exts.includes(ext));
  return {
    ext,
    tag: (ext || "ملف").toUpperCase().slice(0, 5),
    label: type?.label ?? (ext ? `ملف ${ext.toUpperCase()}` : "ملف"),
    color: type?.color ?? "#566573",
  };
}

export function formatSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} بايت`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} كيلوبايت`;
  return `${(n / 1024 / 1024).toFixed(1)} ميغابايت`;
}

// أيقونة ملف صغيرة (ورقة مطوية الزاوية) وعليها الامتداد
export function fileBadge(fileName, className = "file-badge") {
  const t = fileType(fileName);
  const el = document.createElement("span");
  el.className = className;
  el.style.setProperty("--ft-color", t.color);
  el.textContent = t.tag;
  el.title = t.label;
  return el;
}
