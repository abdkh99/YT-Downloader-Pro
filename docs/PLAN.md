# MediaDock — خطة التنفيذ التفصيلية

تطبيق Windows 11 شخصي: Video/Audio Downloader + File Manager.
القرارات المثبتة: Windows 11 فقط · Dark + Light · عرض الصيغ (تلقائي + يدوي) · مشروع جديد من الصفر.

---

## 1. ما الذي أُنجز في هذا التسليم (المرحلة 1 + شريحة عمودية من 2 و4 و5)

ملفات التأسيس **تعمل وتم التحقق منها**: `npm run typecheck` نظيف و`electron-vite build` ينجح.
لم أستطع تشغيل التطبيق نفسه على Windows من بيئتي، فأول `npm run dev` عندك هو الاختبار الحقيقي الأول.

| الوحدة | الحالة |
|---|---|
| Electron + Vite + React + TS + Tailwind | جاهز |
| IPC آمن (contextIsolation + sandbox + preload محدود + تحقق Zod + فحص المُرسِل) | جاهز |
| SQLite + نظام migrations | جاهز (3 جداول: downloads, library_items, settings) |
| محرك yt-dlp: فحص الرابط + جلب الصيغ الفعلية + تحميل + تقدم | جاهز (منقول من الـ BAT) |
| Queue + Pause/Resume/Cancel/Retry + تزامن + منع التكرار | جاهز |
| استرجاع المهام بعد إغلاق التطبيق | جاهز (يكمل بـ `--continue`) |
| التحقق من وجود الملف النهائي قبل "Completed" | جاهز |
| File Manager: تصفح، بحث، فرز، Grid/List، مجلد جديد، إعادة تسمية، سلة المحذوفات، فتح، Explorer | جاهز (أساسي) |
| Dashboard + Settings + Dark/Light | جاهز |
| سكربت تنزيل yt-dlp + FFmpeg + Deno | جاهز |
| Direct HTTP downloads (undici + Range) | **لم يبدأ** (المرحلة 3) |
| تحديث التطبيق وتحديث المحركات | **لم يبدأ** (المرحلة 7) |
| Installer + أيقونة | إعداد جاهز، ينقصه ملف `build/icon.ico` |

## 2. تحويل الـ BAT إلى التطبيق (لا شيء من منطقك القديم يضيع)

| في الـ BAT | في التطبيق |
|---|---|
| `bv[ext=mp4][vcodec^=avc1]+ba[ext=m4a]/bv*+ba/b` | خيار **Auto** (`AUTO_SELECTOR` في `ytdlp.ts`) |
| `--format-sort proto` + `--merge-output-format mp4/mkv` | نفسه |
| `--check-formats` | إعداد "Verify formats" (مفعّل افتراضياً) |
| `--retries 10 --fragment-retries 10 --file-access-retries 3` | نفسها |
| `--no-playlist --windows-filenames` | نفسها |
| `--force-overwrites / --no-overwrites` | إعداد "Overwrite existing files" |
| `%(title)s [%(id)s].%(ext)s` | نفسه |
| `winget install yt-dlp / FFmpeg` | `npm run fetch-binaries` ثم لاحقاً زر تحديث داخل التطبيق |
| `where yt-dlp` | `resolveBinary()`: نسخة المستخدم ← المرفقة ← PATH |

## 3. نقطة جديدة لازم تعرفها: Deno

منذ yt-dlp 2025.11.12 صار تحميل يوتيوب الكامل يحتاج **JavaScript runtime خارجي** (Deno هو الموصى به وهو المفعّل افتراضياً). بدونه تظهر تحذيرات وأحياناً يفشل التحميل بـ 403.
لذلك السكربت ينزّل `deno.exe` أيضاً، والتطبيق يمرره عبر `--js-runtimes deno:<path>`. نسخة yt-dlp الرسمية `.exe` تتضمن مكوّن `yt-dlp-ejs` جاهزاً.
وهذا سبب إضافي لفصل "تحديث المحركات" عن "تحديث التطبيق": YouTube يتغير بوتيرة أسرع من تطبيقك.

## 4. التشغيل الأول

```powershell
npm install
npm run fetch-binaries
npm run dev
```
إذا حاول `npm install` بناء `better-sqlite3` من المصدر فثبّت *Visual Studio Build Tools → Desktop development with C++* ثم أعد المحاولة.

## 5. المراحل القادمة (بالترتيب)

### المرحلة A — اختبار الشريحة الحالية على جهازك (أولاً، قبل أي ميزة جديدة)
1. `npm run dev` وتأكد أن Dashboard يعرض الثلاثة محركات بحالة Ready.
2. الصق رابط يوتيوب عادي ← Analyze ← تظهر الجودات الحقيقية.
3. حمّل بـ Auto، ثم بـ 720p، ثم MP3، ثم صيغة يدوية (فيديو فقط + صوت).
4. جرّب Pause/Resume، ثم أغلق التطبيق أثناء التحميل وافتحه: يجب أن يكمل.
5. أرسل لي أي خطأ يظهر بنصه الكامل وسنصلحه.

**نقاط قد تحتاج ضبطاً بعد أول تشغيل حقيقي (لم أستطع اختبارها هنا):**
- قراءة `--progress-template` (الحقول `NA` عند بعض المصادر).
- شريط التقدم يعيد العدّ من الصفر عند الانتقال من تحميل الفيديو إلى الصوت (يظهر كتقدمين متتاليين). الحل لاحقاً: تتبع ترتيب الـ stream.
- ظهور مسار الملف النهائي (`after_move:filepath`) عندما يكون الملف موجوداً مسبقاً مع `--no-overwrites`.
- حذف ملفات `.part` عند Cancel (حالياً تبقى، وتُستخدم عند إعادة المحاولة).

### المرحلة B — Direct Download Engine (HTTP/HTTPS)
- `src/main/downloads/providers/direct.ts` بـ undici + Streams.
- ملف مؤقت `.part` + `Range` للاستكمال، والتحقق من `Accept-Ranges` و`ETag`/`Content-Length`.
- نفس حالات الدورة (`queued → downloading → completed`) ونفس `DownloadManager`: نحوّل `start()` إلى provider interface (`ytdlp` | `direct`) بدل الاستدعاء المباشر.
- تحديد السرعة بـ Transform stream. اكتشاف نوع الرابط تلقائياً (ملف مباشر أم صفحة فيديو).
- **قبول:** ملف 2GB يكتمل بدون تلف، ويستكمل بعد فصل الإنترنت.

### المرحلة C — صقل الوسائط
- تجميع تقدم الفيديو+الصوت في شريط واحد.
- أسماء ملفات قابلة للتخصيص (قالب output).
- قوائم التشغيل (Playlist): فحص ثم اختيار العناصر.
- ترجمات (subtitles) وthumbnail مدمجة اختيارياً.
- **قبول:** رابط بدون avc1 يرجع إلى WebM/MKV بدون فشل.

### المرحلة D — File Manager متقدم
- نقل/نسخ (Clipboard داخلي)، تحديد متعدد، سحب وإفلات.
- chokidar لمراقبة مجلد التحميل وتحديث القائمة تلقائياً.
- ربط `library_items` بالواجهة (بحث في المكتبة المحمّلة فقط).
- معاينة معلومات الملف (مدة/codec عبر ffprobe).

### المرحلة E — الاستقرار
- إغلاق الشاشة/Sleep أثناء التحميل (`powerSaveBlocker`).
- إعادة محاولة تلقائية عند انقطاع الشبكة مع backoff.
- اختبارات وحدة لـ `buildDownloadArgs` و`parseLine` و`friendlyError` (Vitest).
- Logging إلى ملف في `%APPDATA%\mediadock\logs` (مع سجل stderr الكامل لكل مهمة).
- اختبار 10+ تحميلات متزامنة بدون تجمّد الواجهة (حالياً الإرسال مُخنَّق كل 250ms).

### المرحلة F — تحديث المحركات
- `engines/updater.ts`: ينزّل yt-dlp الجديد إلى `%APPDATA%\mediadock\binaries` (له أولوية على المرفق).
- يعرض النسخة الحالية والأحدث، وزر مستقل لكل محرك، ويرفض التحديث أثناء وجود تحميل نشط.
- yt-dlp: `yt-dlp.exe -U` أو إعادة تنزيل `releases/latest`. FFmpeg وDeno: إعادة تنزيل الأرشيف.

### المرحلة G — إصدار Windows
- أيقونة `build/icon.ico` (256×256) ثم إلغاء التعليق في `electron-builder.yml`.
- `npm run dist` ينتج مثبّت NSIS في `release/`.
- تحديث التطبيق عبر `electron-updater` + GitHub Releases (اختياري لتطبيق شخصي: يمكنك نسخ المثبّت يدوياً).
- اختبار: تثبيت، ترقية فوق نسخة قديمة (تبقى الإعدادات والتحميلات)، إزالة.
- توقّع تحذير SmartScreen لأن المثبّت غير موقّع؛ للاستخدام الشخصي يكفي "More info → Run anyway".

## 6. قرارات تصميمية أحتاج تأكيدك عليها (لها افتراضات حالياً)

1. **لغة الواجهة:** English حالياً (مثل الـ BAT). النصوص مركزية في المكوّنات، وإضافة العربية تعني أيضاً دعم RTL. هل تريدها؟
2. **المجلد الافتراضي:** `Downloads\MediaDock` (غيّرته عن `YouTube Downloads` لأن التطبيق أعمّ من يوتيوب). يتغير من Settings.
3. **التراخيص:** FFmpeg المحمّل هو نسخة GPL. للاستخدام الشخصي بلا توزيع لا مشكلة، وإذا وزّعت التطبيق لاحقاً راجع التراخيص (يمكن التحويل لنسخة LGPL).

## 7. معايير القبول (محدّثة)

- [ ] تحميل فيديو بـ Auto وبـ جودة محددة وبصيغة يدوية.
- [ ] الجودات المعروضة هي ما يعيده المصدر فقط.
- [ ] لا يظهر Completed قبل انتهاء الدمج وتحقق وجود الملف.
- [ ] Pause/Resume يكمل من `.part` وليس من الصفر.
- [ ] إغلاق التطبيق أثناء التحميل ثم فتحه: المهمة تكمل.
- [ ] نفس الرابط + نفس الجودة لا يُضاف مرتين.
- [ ] الواجهة لا تتجمد مع 10 تحميلات.
- [ ] تثبيت/ترقية/إزالة بدون فقدان الإعدادات.

## 8. هيكل المشروع

```
src/
  main/        index.ts · paths.ts · database/ · downloads/{manager,ytdlp}.ts · files/ · ipc/ · system/
  preload/     index.ts            ← الواجهة الوحيدة بين React والنظام
  renderer/    src/{App,components,features,stores,lib}
  shared/      types.ts · schemas.ts (Zod) · ipc.ts
scripts/       fetch-binaries.mjs
resources/binaries/   ← yt-dlp.exe · ffmpeg.exe · ffprobe.exe · deno.exe
```
قاعدة ثابتة: React لا ينفّذ أي عملية تحميل. كل تغيير حالة يحدث في `DownloadManager` ويُحفظ في SQLite ثم يُبث للواجهة.
