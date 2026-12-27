// إعدادات الترخيص — أنشأته أداة التراخيص (license-tool)
// المفتاح العام يتحقق من مفاتيح التفعيل فقط ولا يستطيع توليدها، فوجوده هنا آمن.
export const LICENSE_PUBLIC_KEY =
  "MCowBQYDK2VwAyEArL2ISOtvj8SVQrEle+6OhveVpUsJb7yEDOHwmNvOHrI=";

// قائمة التراخيص الملغاة: يقرؤها البرنامج عند توفر الإنترنت
export const LICENSE_REVOKE_URLS = [
  "https://gist.githubusercontent.com/ibn5imi1/506dab63af64e14997fdab7d102b3906/raw/licenses.txt",
  "https://api.github.com/gists/506dab63af64e14997fdab7d102b3906"
];
