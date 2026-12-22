/**
 * الصوت الوحيد المضمّن جوه التطبيق: بيشتغل من غير إنترنت ومن غير تنزيل،
 * وبيقوم مقام أي صوت لسه ما اتنزّلش. باقي المكتبة بتتنزّل عند الطلب.
 */
export const BUNDLED_ADHAN_FILES = {
  full: require("@/assets/audio/adhan/haram.m4a") as number,
  short: require("@/assets/audio/adhan/haram-short.m4a") as number,
};
