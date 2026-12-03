# ساخت PageCut

## محیط توسعه

- Windows 10 یا 11، ۶۴بیتی
- Node.js نسخه ۲۲ یا جدیدتر
- اتصال اینترنت فقط برای `npm install` و دانلود Electron

وابستگی اجرایی جداگانه‌ای نصب نمی‌شود. Ghostscript، Poppler، Python و Java بخشی از build نیستند.

## نصب و اجرای توسعه

```bash
npm install
npm run dev
```

`npm install` دارایی‌های PDF.js را در `src/renderer/public` کپی می‌کند. `npm run dev` قبل از Electron این کار را تکرار می‌کند و موتور استخراج را با esbuild در `out/main/pdfWorker.js` می‌سازد.

## بررسی نوع و تست

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
```

`npm test` منطق انتخاب صفحه و استخراج واقعی pdf-lib را بدون پنجره اجرا می‌کند. `test:e2e` باید بعد از `build` اجرا شود و پنجره Electron را باز می‌کند.

## بسته ویندوز

```bash
npm run dist
```

این دستور ابتدا برنامه را build می‌کند و سپس electron-builder دو هدف می‌سازد:

- NSIS، نصب‌کننده `release/PageCut-1.0.0-x64.exe`
- Portable، `release/PageCut-1.0.0-portable.exe`

هر دو فقط معماری x64 هستند. آیکون از `resources/icon.ico` خوانده می‌شود و با `node scripts/generate-icon.mjs` ساخته می‌شود.

`npm run dist:dir` فقط پوشه بدون نصب‌کننده را می‌سازد و برای آزمایش سریع محتوای بسته‌شده مفید است.

## داخل بسته

electron-builder خروجی `out` را در asar قرار می‌دهد و `pdfWorker.js` را از asar خارج می‌کند تا فرآیند کمکی بتواند آن را اجرا کند. PDF.js، React و کد رابط داخل بسته رندرر هستند. pdf-lib داخل بسته موتور استخراج است. کاربر برای اجرای فایل نصب‌شده به Node نیاز ندارد.

اگر مسیر پروژه فاصله داشته باشد، electron-builder گاهی در مرحله NSIS حساس است. در این مخزن مسیر کاربر فاصله دارد. اگر بسته‌سازی به همین دلیل شکست خورد، ساخت را از یک مسیر بدون فاصله تکرار کنید و پوشه `out` را آنجا کپی نکنید؛ کل پروژه باید آنجا باشد تا `node_modules` پیدا شود.

## دارایی‌های PDF.js

این پوشه‌ها از `node_modules/pdfjs-dist` کپی می‌شوند و نباید به CDN اشاره کنند:

- `cmaps`
- `standard_fonts`
- `wasm`
- `iccs`

Worker از همان نسخه `pdfjs-dist` و با import باندلر وارد می‌شود تا نسخه کتابخانه و worker یکی باشد.

## امضا

این اسکریپت گواهی Authenticode ندارد. نصب‌کننده امضا نمی‌شود. برای انتشار عمومی باید گواهی سازمان روی دستور electron-builder گذاشته شود. تا آن زمان، ویندوز ممکن است اجرای فایل را متوقف کند و کاربر باید هشدار ناشر ناشناس را خودش بپذیرد.
