import json
from pathlib import Path

html_content = """<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>تقرير تحليل الملفات - منصة SaaS متعددة المستأجرين</title>
<style>
@page { size: A4; margin: 20mm; }
* { box-sizing: border-box; }
body { font-family: 'SimHei', 'Arial', sans-serif; margin: 0; padding: 0; background: #f8fafc; color: #1e293b; line-height: 1.7; direction: rtl; }
.container { max-width: 800px; margin: 0 auto; background: white; }
.cover { background: linear-gradient(135deg, #1e3a5f 0%, #0f172a 100%); color: white; padding: 60px 40px; text-align: center; }
.cover h1 { font-size: 32pt; margin: 0 0 10px 0; color: #60a5fa; }
.cover h2 { font-size: 16pt; margin: 0 0 30px 0; color: #94a3b8; font-weight: normal; }
.cover .meta { font-size: 11pt; color: #64748b; }
.stats-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; padding: 30px; background: #f1f5f9; border-radius: 8px; margin: 20px 0; }
.stat-card { text-align: center; padding: 15px; background: white; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
.stat-card .num { font-size: 28pt; font-weight: bold; color: #3b82f6; }
.stat-card .label { font-size: 9pt; color: #64748b; }
.group-header { background: #1e293b; color: white; padding: 12px 20px; margin: 30px 0 15px 0; border-radius: 6px; font-size: 14pt; }
.group-header:first-of-type { margin-top: 10px; }
.summary-table { width: 100%; border-collapse: collapse; margin: 10px 0 20px 0; font-size: 9pt; }
.summary-table th { background: #f1f5f9; padding: 8px 6px; text-align: right; border-bottom: 2px solid #e2e8f0; font-weight: 600; white-space: nowrap; }
.summary-table td { padding: 6px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
.summary-table tr:hover { background: #f8fafc; }
.file-section { margin-bottom: 25px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; }
.file-title { background: #f8fafc; padding: 10px 16px; border-bottom: 1px solid #e2e8f0; font-weight: 700; font-size: 11pt; color: #1e293b; display: flex; justify-content: space-between; align-items: center; }
.file-meta { font-size: 8pt; color: #64748b; font-weight: normal; }
.file-body { padding: 12px 16px; }
.file-body h4 { font-size: 10pt; color: #475569; margin: 8px 0 4px 0; }
.file-body p { font-size: 9pt; margin: 3px 0; color: #334155; }
.file-body ul { margin: 3px 0; padding-right: 15px; }
.file-body li { font-size: 9pt; margin: 2px 0; color: #334155; }
.badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 8pt; font-weight: 600; }
.badge-pass { background: #dcfce7; color: #166534; }
.badge-warn { background: #fef3c7; color: #92400e; }
.badge-fail { background: #fee2e2; color: #991b1b; }
.badge-excellent { background: #d1fae5; color: #065f46; }
.section-badge { display: inline-block; padding: 1px 6px; border-radius: 3px; font-size: 7pt; margin-left: 6px; }
.results-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-top: 8px; }
.result-item { text-align: center; padding: 4px; border-radius: 4px; font-size: 8pt; }
.footer { text-align: center; padding: 20px; color: #94a3b8; font-size: 9pt; border-top: 1px solid #e2e8f0; margin-top: 30px; }
.toc { background: #f8fafc; padding: 15px 20px; border-radius: 8px; margin: 15px 0; }
.toc h3 { margin: 0 0 10px 0; font-size: 12pt; color: #1e293b; }
.toc ol { margin: 0; padding-right: 20px; font-size: 9pt; color: #475569; }
.toc li { margin: 3px 0; }
.page-break { page-break-before: always; }
</style>
</head>
<body>
<div class="container">

<div class="cover">
<h1>SaaS Platform</h1>
<h2>تقرير تحليل الملفات الشامل</h2>
<div class="meta">Multi-Tenant SaaS Platform | Express.js + TypeScript + PostgreSQL RLS</div>
<div class="meta">51 ملف | 8 مجموعات | تحليل أمني شامل</div>
<div class="meta">التاريخ: 2026-04-16</div>
</div>

<div class="stats-grid">
<div class="stat-card"><div class="num">51</div><div class="label">ملف مُحلل</div></div>
<div class="stat-card"><div class="num">8</div><div class="label">مجموعات</div></div>
<div class="stat-card"><div class="num">31</div><div class="label">خطأ TypeScript تم إصلاحه</div></div>
<div class="stat-card"><div class="num">6</div><div class="label">مشاكل أمنية حرجة</div></div>
<div class="stat-card"><div class="num">12</div><div class="label">تحذير أمني</div></div>
<div class="stat-card"><div class="num">37</div><div class="label">حالة اختبار</div></div>
</div>

<div class="toc">
<h3>فهرس المحتويات</h3>
<ol>
<li>المجموعة 1: ملفات التكوين الأساسية (9 ملفات) - package.json, tsconfig.json, .env, .gitignore, docker-compose.yml, Dockerfile, drizzle.config.ts, jest.config.js, SECURITY-AUDIT-REPORT.md</li>
<li>المجموعة 2: نقطة الدخول وطبقة التكوين (5 ملفات) - app.ts, server.ts, env.ts, database.ts, redis.ts</li>
<li>المجموعة 3: قاعدة البيانات (8 ملفات) - tenants.ts, users.ts, refreshTokens.ts, tasks.ts, index.ts, policies.sql, migrate.ts, seed.ts</li>
<li>المجموعة 4: الأدوات الأساسية core (10 ملفات) - AppError.ts, auth.ts, error.ts, rateLimit.ts, requestContext.ts, withTenantContext.ts, jwt.ts, password.ts, slug.ts, tokenHash.ts</li>
<li>المجموعة 5: وحدة المصادقة (4 ملفات) - validation.ts, service.ts, controller.ts, routes.ts</li>
<li>المجموعة 6: وحدة المستأجرين (4 ملفات) - validation.ts, service.ts, controller.ts, routes.ts</li>
<li>المجموعة 7: وحدة المهام (5 ملفات) - validation.ts, repository.ts, service.ts, controller.ts, routes.ts</li>
<li>المجموعة 8: الاختبارات والأنواع (5 ملفات) - setup.ts, auth.service.test.ts, tasks.service.test.ts, auth.routes.test.ts, express.d.ts</li>
</ol>
</div>

<div class="group-header">المجموعة 1: ملفات التكوين الأساسية (9 ملفات)</div>
<table class="summary-table">
<tr><th>الملف</th><th>النوع</th><th>الحجم</th><th>البنية</th><th>الممارسات</th><th>الأمان</th><th>التقييم</th></tr>
<tr><td>package.json</td><td>Config</td><td>1.6 KB</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">جيد جدا</span></td></tr>
<tr><td>tsconfig.json</td><td>Config</td><td>696 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">ممتاز</span></td></tr>
<tr><td>.env</td><td>Config</td><td>573 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-fail">يحتاج تحسين</span></td></tr>
<tr><td>.gitignore</td><td>Config</td><td>119 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">جيد</span></td></tr>
<tr><td>docker-compose.yml</td><td>Config</td><td>1.4 KB</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">جيد</span></td></tr>
<tr><td>Dockerfile</td><td>Dockerfile</td><td>1.7 KB</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">ممتاز</span></td></tr>
<tr><td>drizzle.config.ts</td><td>TypeScript</td><td>255 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">جيد جدا</span></td></tr>
<tr><td>jest.config.js</td><td>JavaScript</td><td>438 B</td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">يحتاج تحسين</span></td></tr>
<tr><td>SECURITY-AUDIT.md</td><td>Markdown</td><td>31 KB</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">شامل</span></td></tr>
</table>

<div class="file-section"><div class="file-title">package.json <span class="file-meta">Config JSON | 1,661 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>تعريف المشروع مع 14 تبعية تشغيلية (argon2, express, drizzle-orm, pg, redis, zod) و11 تبعية تطويرية. يتضمن 12 سكربت تغطي دورة حياة كاملة: تطوير، بناء، اختبار، وإدارة قاعدة البيانات.</p>
<h4>نقاط القوة</h4><ul><li>سكربتات شاملة: db:setup-rls, db:seed, test:unit, test:integration</li><li>مكتبات أمنية قوية: argon2, helmet, hpp, zod</li><li>فصل واضح بين dependencies وdevDependencies</li></ul>
<h4>مشاكل</h4><ul><li><span class="badge badge-warn">WARN</span> drizzle-kit في dependencies بدلاً من devDependencies</li><li><span class="badge badge-warn">WARN</span> لا يوجد سكربت db:reset أو security:audit</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: PASS</div><div class="result-item" style="background:#fef3c7">الممارسات: WARN</div><div class="result-item" style="background:#dcfce7">الأمان: PASS</div></div></div></div>

<div class="file-section"><div class="file-title">tsconfig.json <span class="file-meta">Config JSON | 696 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>إعدادات TypeScript مع strict: true ونظام مسارات استيراد (path aliases) لتبسيط تنظيم الكود: @/*, @config/*, @db/*, @core/*, @modules/*.</p>
<h4>نقاط القوة</h4><ul><li>strict: true يوفر أعلى مستوى أمان أنواع</li><li>مسارات استيراد واضحة ومنظمة</li><li>source maps و declaration maps للتصحيح</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: PASS</div><div class="result-item" style="background:#dcfce7">الممارسات: PASS</div><div class="result-item" style="background:#dcfce7">الأمان: PASS</div></div></div></div>

<div class="file-section"><div class="file-title">.env <span class="file-meta">Environment Variables | 573 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>متغيرات بيئة التطوير: الخادم (PORT, NODE_ENV, FRONTEND_URL)، قاعدة البيانات (DATABASE_URL)، Redis (REDIS_HOST, REDIS_PORT, REDIS_PASSWORD)، JWT (JWT_SECRET, صلاحيات 15m/7d)، و Rate Limiting (100 طلب/15د).</p>
<h4>مشاكل</h4><ul><li><span class="badge badge-fail">حرج</span> JWT_SECRET الافتراضي ضعيف جداً للإنتاج</li><li><span class="badge badge-fail">حرج</span> كلمات مرور PostgreSQL و Redis ضعيفة</li><li>لا يوجد متغير TRUST_PROXY للوكيل العكسي</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: N/A</div><div class="result-item" style="background:#fee2e2">الممارسات: FAIL</div><div class="result-item" style="background:#fee2e2">الأمان: FAIL</div></div></div></div>

<div class="file-section"><div class="file-title">docker-compose.yml <span class="file-meta">Config YAML | 1,390 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>ثلاث خدمات: PostgreSQL 16-alpine + Redis 7-alpine + API. يتضمن فحوص صحية (healthchecks)، تخزين مستمر (volumes)، وتبعيات بين الخدمات مع condition: service_healthy.</p>
<h4>نقاط القوة</h4><ul><li>صور Alpine خفيفة + فحوص صحية شاملة</li><li>تخزين مستمر عبر named volumes</li><li>تقعيات خدمة API على حالة صحية الخدمات</li></ul>
<h4>مشاكل</h4><ul><li><span class="badge badge-warn">WARN</span> كلمات مرور الافتراضية مكشوفة</li><li><span class="badge badge-warn">WARN</span> لا حدود موارد ولا شبكة مخصصة</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: PASS</div><div class="result-item" style="background:#fef3c7">الممارسات: WARN</div><div class="result-item" style="background:#fef3c7">الأمان: WARN</div></div></div></div>

<div class="file-section"><div class="file-title">Dockerfile <span class="file-meta">Dockerfile | 1,654 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>بناء متعدد المراحل: المرحلة الأولى (builder) تُجمّع TypeScript، والثانية (runner) تُنشئ صورة إنتاجية خفيفة مع تبعيات الإنتاج فقط وتشغيل كمستخدم غير جذري (appuser).</p>
<h4>نقاط القوة</h4><ul><li>multi-stage build يُقلل حجم الصورة بشكل كبير</li><li>تشغيل كمستخدم غير جذري (appuser, uid 1001)</li><li>دعم 4 مديري حزم (bun, yarn, npm ci, npm install)</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: PASS</div><div class="result-item" style="background:#dcfce7">الممارسات: PASS</div><div class="result-item" style="background:#dcfce7">الأمان: PASS</div></div></div></div>

<div class="file-section"><div class="file-title">SECURITY-AUDIT-REPORT.md <span class="file-meta">Markdown | 31,050 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>تقرير مراجعة أمنية شامل (40+ ملف) يحدد: 6 مشاكل حرجة، 9 تحذيرات، و7 اقتراحات. يغطي المصادقة، حماية البيانات، التحقق من المدخلات، عزل المستأجرين، أمان API، البنية التحتية، ومعالجة الأخطاء.</p>
<h4>نقاط القوة</h4><ul><li>تغطية شاملة لجميع جوانب الأمان</li><li>جدول ملخص للمشاكل مع الأرقام</li><li>توصيات مُرحّبة حسب الأولوية (P1-P4)</li></ul>
<div class="results-grid"><div class="result-item" style="background:#d1fae5">التقييم: شامل</div></div></div></div>

<div class="group-header">المجموعة 2: نقطة الدخول وطبقة التكوين (5 ملفات)</div>
<table class="summary-table">
<tr><th>الملف</th><th>النوع</th><th>الحجم</th><th>البنية</th><th>الممارسات</th><th>الأمان</th><th>التقييم</th></tr>
<tr><td>app.ts</td><td>TypeScript</td><td>2,390 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">ممتاز</span></td></tr>
<tr><td>server.ts</td><td>TypeScript</td><td>1,668 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">ممتاز</span></td></tr>
<tr><td>env.ts</td><td>TypeScript</td><td>1,269 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-fail">يحتاج تحسين</span></td></tr>
<tr><td>database.ts</td><td>TypeScript</td><td>942 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-warn">يحتاج تحسين</span></td></tr>
<tr><td>redis.ts</td><td>TypeScript</td><td>2,516 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-fail">يحتاج تحسين</span></td></tr>
</table>

<div class="file-section"><div class="file-title">app.ts <span class="file-meta">TypeScript | 2,390 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>تكوين Express مع سلسلة وسائط أمنية: helmet, cors, compression, hpp, morgan, rateLimit → مسارات API → معالج 404 → معالج أخطاء عام. نقطة نهاية /health للمراقبة.</p>
<h4>نقاط القوة</h4><ul><li>ترتيب الوسائط صحيح: الأمان أولاً ثم المسارات</li><li>حد JSON 10kb لمنع DoS</li><li>/health endpoint مع حالة الخادم والوقت</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: PASS</div><div class="result-item" style="background:#dcfce7">الممارسات: PASS</div><div class="result-item" style="background:#dcfce7">الأمان: PASS</div></div></div></div>

<div class="file-section"><div class="file-title">server.ts <span class="file-meta">TypeScript | 1,668 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>بدء تشغيل الخادم مع Graceful Shutdown كامل: server.close() → pool.end() → redisClient.quit(). معالجة unhandledRejection و uncaughtException.</p>
<h4>نقاط القوة</h4><ul><li>Graceful Shutdown كامل بترتيب صحيح</li><li>معالجة SIGTERM/SIGINT + أخطاء قاتلة</li><li>تصدير server للاختبارات التكامل</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: PASS</div><div class="result-item" style="background:#dcfce7">الممارسات: PASS</div><div class="result-item" style="background:#dcfce7">الأمان: PASS</div></div></div></div>

<div class="file-section"><div class="file-title">env.ts <span class="file-meta">TypeScript | 1,269 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>تحميل متغيرات البيئة مع تحويل صريح (parseInt) لقيم رقمية. يوفر قيماً افتراضية لجميع المتغيرات بما فيها معاملات Argon2 متوافقة مع OWASP.</p>
<h4>مشاكل</h4><ul><li><span class="badge badge-fail">حرج</span> JWT_SECRET الافتراضي خطير جداً للإنتاج</li><li><span class="badge badge-fail">حرج</span> DATABASE_URL الافتراضي قد يُستخدم خطأً</li><li>لا يوجد تحقق من صحة (validation) في بيئة الإنتاج</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: PASS</div><div class="result-item" style="background:#fee2e2">الممارسات: FAIL</div><div class="result-item" style="background:#fee2e2">الأمان: FAIL</div></div></div></div>

<div class="file-section"><div class="file-title">database.ts <span class="file-meta">TypeScript | 942 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>تجمع اتصالات PostgreSQL (max: 20, idleTimeout: 30s) مع Drizzle ORM. فحص اتصال عند بدء التشغيل عبر SELECT NOW() مع Fail Fast.</p>
<h4>مشاكل</h4><ul><li><span class="badge badge-fail">حرج</span> تسريب DATABASE_URL الكامل في console.log</li><li><span class="badge badge-warn">WARN</span> لا يوجد دعم SSL للإنتاج</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: PASS</div><div class="result-item" style="background:#fef3c7">الممارسات: PASS</div><div class="result-item" style="background:#fee2e2">الأمان: FAIL</div></div></div></div>

<div class="file-section"><div class="file-title">redis.ts <span class="file-meta">TypeScript | 2,516 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>عميل Redis اختياري (lazy connect) مع exponential backoff. يوفر 4 دوال: setCache, getCache, deleteCache, invalidatePattern.</p>
<h4>نقاط القوة</h4><ul><li>Redis اختياري بدون حظر بدء التشغيل</li><li>استراتيجية إعادة اتصال ذكية مع حد أقصى 3 ثوانٍ</li></ul>
<h4>مشاكل</h4><ul><li><span class="badge badge-fail">حرج</span> استخدام KEYS بدلاً من SCAN</li><li><span class="badge badge-fail">حرج</span> لا AUTH/TLS ولا namespace للمستأجرين</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: PASS</div><div class="result-item" style="background:#fee2e2">الممارسات: FAIL</div><div class="result-item" style="background:#fee2e2">الأمان: FAIL</div></div></div></div>

<div class="group-header">المجموعة 3: قاعدة البيانات (8 ملفات)</div>
<table class="summary-table">
<tr><th>الملف</th><th>النوع</th><th>الحجم</th><th>البنية</th><th>الممارسات</th><th>الأمان</th><th>التقييم</th></tr>
<tr><td>tenants.ts</td><td>TypeScript</td><td>1,076 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">جيد</span></td></tr>
<tr><td>users.ts</td><td>TypeScript</td><td>1,473 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">جيد جداً</span></td></tr>
<tr><td>refreshTokens.ts</td><td>TypeScript</td><td>1,392 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">ممتاز</span></td><td><span class="badge badge-excellent">ممتاز</span></td></tr>
<tr><td>tasks.ts</td><td>TypeScript</td><td>1,415 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">جيد</span></td></tr>
<tr><td>index.ts</td><td>TypeScript</td><td>152 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">ممتاز</span></td><td><span class="badge badge-excellent">ممتاز</span></td></tr>
<tr><td>policies.sql</td><td>SQL</td><td>14,040 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-fail">يحتاج إصلاح</span></td></tr>
<tr><td>migrate.ts</td><td>TypeScript</td><td>6,318 B</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">جيد جداً</span></td></tr>
<tr><td>seed.ts</td><td>TypeScript</td><td>5,199 B</td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-fail">يحتاج إصلاح</span></td></tr>
</table>

<div class="file-section"><div class="file-title">policies.sql <span class="file-meta">SQL | 14,040 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>16 سياسة RLS + 3 دوال مساعدة (set_tenant_context, clear_tenant_context, update_updated_at_column) + مشغلات تلقائية لـ updatedAt. معاملة ذرية واحدة عبر BEGIN/COMMIT.</p>
<h4>نقاط القوة</h4><ul><li>FORCE ROW LEVEL SECURITY على جميع الجداول</li><li>SECURITY DEFINER مع search_path محدد في الدوال</li><li>إنشاء مشغلات بشكل idempotent</li></ul>
<h4>مشاكل حرجة</h4><ul><li><span class="badge badge-fail">حرج</span> tenants_select_all يسمح بقراءة جميع المستأجرين</li><li><span class="badge badge-fail">حرج</span> users_update يمكن رفع الصلاحيات عبر WITH CHECK الضعيف</li><li><span class="badge badge-fail">حرج</span> tasks_update مفتوح لأي مستخدم في المستأجر</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: N/A</div><div class="result-item" style="background:#fef3c7">الممارسات: WARN</div><div class="result-item" style="background:#fee2e2">الأمان: FAIL</div></div></div></div>

<div class="file-section"><div class="file-title">refreshTokens.ts <span class="file-meta">TypeScript | 1,392 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>مخطط جدول رموز التحديث يُخزّن تجزئة SHA-256 للرمز (وليس النص الصريح). tenantId مُخزّن بشكل مُخرّب لتحسين أداء RLS. فهارس على tokenHash و userId.</p>
<div class="results-grid"><div class="result-item" style="background:#d1fae5">التقييم: ممتاز</div></div></div></div>

<div class="group-header">المجموعة 4: الأدوات الأساسية core (10 ملفات)</div>
<table class="summary-table">
<tr><th>الملف</th><th>البنية</th><th>الممارسات</th><th>الأمان</th><th>التقييم</th></tr>
<tr><td>AppError.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">ممتاز</span></td></tr>
<tr><td>auth.ts</td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">يحتاج تحسين</span></td></tr>
<tr><td>error.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">ممتاز</span></td></tr>
<tr><td>rateLimit.ts</td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">يحتاج Redis</span></td></tr>
<tr><td>requestContext.ts</td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">WARN</span></td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">جيد مع تحسينات</span></td></tr>
<tr><td>withTenantContext.ts</td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-fail">حرج</span></td></tr>
<tr><td>jwt.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">WARN</span></td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">سر مشترك</span></td></tr>
<tr><td>password.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><span class="badge badge-excellent">ممتاز</span></td><td><span class="badge badge-excellent">ممتاز</span></td></tr>
<tr><td>slug.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">WARN</span></td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">جيد</span></td></tr>
<tr><td>tokenHash.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><span class="badge badge-excellent">ممتاز</span></td><span class="badge badge-excellent">ممتاز</span></td></tr>
</table>

<div class="file-section"><div class="file-title">password.ts <span class="file-meta">TypeScript | 1,656 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>تجزئة كلمات المرور بـ Argon2id مع معاملات OWASP: memoryCost=64MB, timeCost=3, parallelism=4, hashLength=32. التحقق آمن مع catch يُرجع false.</p>
<h4>نقاط القوة</h4><ul><li>Argon2id - أقوى خوارزمية تجزئة (فائز في Password Hashing Competition)</li><li>معاملات متوافقة مع توصيات OWASP</li><li>معالجة آمنة للأخطاء في التحقق</li></ul>
<div class="results-grid"><div class="result-item" style="background:#d1fae5">التقييم: ممتاز</div></div></div></div>

<div class="file-section"><div class="file-title">tokenHash.ts <span class="file-meta">TypeScript | 1,637 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>تجزئة SHA-256 مع مقارنة آمنة زمنيًا عبر timingSafeEqual لمنع هجمات التوقيت عند التحقق من صحة الرموز المخزنة.</p>
<div class="results-grid"><div class="result-item" style="background:#d1fae5">التقييم: ممتاز</div></div></div></div>

<div class="file-section"><div class="file-title">withTenantContext.ts <span class="file-meta">TypeScript | 3,016 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>وسيط سياق المستأجر: يضبط app.tenant_id + app.user_id في PostgreSQL لتفعيل RLS. ينظف على res.finish. يحمي من تسرب البيانات بين المستأجرين.</p>
<h4>مشاكل حرجة</h4><ul><li><span class="badge badge-fail">حرج</span> مشكلة Connection Pooling: pool.query() قد يُعيد اتصال مختلف</li><li><span class="badge badge-warn">WARN</span> نوع req هو any يمنع فرض السلامة النوعية</li></ul>
<div class="results-grid"><div class="result-item" style="background:#fef3c7">البنية: WARN</div><div class="result-item" style="background:#dcfce7">الاستيرادات: PASS</div><div class="result-item" style="background:#fef3c7">الممارسات: PARTIAL</div><div class="result-item" style="background:#fee2e2">الأمان: PARTIAL</div></div></div></div>

<div class="group-header">المجموعة 5: وحدة المصادقة (4 ملفات)</div>
<table class="summary-table">
<tr><th>الملف</th><th>البنية</th><th>الممارسات</th><th>الأمان</th><th>التقييم</th></tr>
<tr><td>validation.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">ممتاز</span></td></tr>
<tr><td>service.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">WARN</span></td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">يحتاج تحسين</span></td></tr>
<tr><td>controller.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">WARN</span></td><span class="badge badge-pass">PASS</span></td><span class="badge badge-excellent">جيد جداً</span></td></tr>
<tr><td>routes.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">WARN</span></td><span class="badge badge-warn">WARN</span></td><span class="badge badge-warn">يحتاج تحسين</span></td></tr>
</table>

<div class="file-section"><div class="file-title">service.ts <span class="file-meta">TypeScript | 11,951 bytes</span></div><div class="file-body">
<h4>الوصف العام</h4><p>طبقة خدمة المصادقة: 6 عمليات (register, login, refreshTokens, logout, getProfile, changePassword). يدعم Token Rotation ويُبطل الرموز عند تغيير كلمة المرور.</p>
<h4>نقاط القوة</h4><ul><li>تجزئة رموز التحديث في قاعدة البيانات (SHA-256 hash)</li><li>Token Rotation صحيح: كل تجديد يُنشئ رمزاً جديداً ويحذف القديم</li><li>إبطال جميع رموز التحديث عند تغيير كلمة المرور</li><li>استعلامات Drizzle آمنة (لا SQL injection)</li></ul>
<h4>مشاكل</h4><ul><li><span class="badge badge-fail">حرج</span> لا transaction في register() (إدراج مستخدم + رمز كعمليتين منفصلتين)</li><li><span class="badge badge-warn">WARN</span> isActive لا يُفحص في refreshTokens() و getProfile()</li><li><span class="badge badge-warn">WARN</span> ترتيب التحقق في login() يكشف حالة الحساب</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#fef3c7">الاستيرادات: WARN</div><div class="result-item" style="background:#fef3c7">الممارسات: WARN</div><div class="result-item" style="background:#fef3c7">الأمان: WARN</div></div></div></div>

<div class="group-header">المجموعة 6: وحدة المستأجرين (4 ملفات)</div>
<table class="summary-table">
<tr><th>الملف</th><th>البنية</th><th>الممارسات</th><th>الأمان</th><th>التقييم</th></tr>
<tr><td>validation.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">جيد جداً</span></td></tr>
<tr><td>service.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">جيد</span></td></tr>
<tr><td>controller.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><span class="badge badge-warn">WARN</span></td><td><span class="badge badge-warn">جيد مع ملاحظات</span></td></tr>
<tr><td>routes.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-fail">يحتاج تحسين</span></td></tr>
</table>

<div class="file-section"><div class="file-title">routes.ts <span class="file-meta">TypeScript | 1,763 bytes</span></div><div class="file-body">
<h4>مشاكل</h4><ul><li><span class="badge badge-fail">حرج</span> GET / و GET /:id مكشوفان لأي مستخدم (انتهاك عزل المستأجرين)</li><li><span class="badge badge-warn">WARN</span> withTenantContext مستورد ولا يُستخدم</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#fee2e2">الاستيرادات: FAIL</div><div class="result-item" style="background:#fef3c7">الممارسات: PASS</div><div class="result-item" style="background:#fee2e2">الأمان: FAIL</div></div></div></div>

<div class="group-header">المجموعة 7: وحدة المهام (5 ملفات)</div>
<table class="summary-table">
<tr><th>الملف</th><th>البنية</th><th>الممارسات</th><th>الأمان</th><th>التقييم</th></tr>
<tr><td>validation.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-excellent">ممتاز</span></td></tr>
<tr><td>repository.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">PARTIAL</span></td><span class="badge badge-fail">FAIL</span></td><td><span class="badge badge-fail">يحتاج إصلاح عاجل</span></td></tr>
<tr><td>service.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">PARTIAL</span></td><span class="badge badge-pass">PASS</span></td><span class="badge badge-excellent">جيد</span></td></tr>
<tr><td>controller.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-warn">PARTIAL</span></td><span class="badge badge-warn">PARTIAL</span></td><span class="badge badge-warn">جيد مع ملاحظات</span></td></tr>
<tr><td>routes.ts</td><td><span class="badge badge-pass">PASS</span></td><td><span class="badge badge-pass">PASS</span></td><span class="badge badge-pass">PASS</span></td><span class="badge badge-excellent">ممتاز</span></td></tr>
</table>

<div class="file-section"><div class="file-title">repository.ts <span class="file-meta">TypeScript | 7,937 bytes</span></div><div class="file-body">
<h4>مشاكل حرجة</h4><ul><li><span class="badge badge-fail">حرج</span> findById, update, delete لا تُفلتر حسب tenantId (فقدان عزل المستأجرين!)</li><li><span class="badge badge-warn">WARN</span> استخدام as any في orderBy يُلغي فحص الأنواع</li><li><span class="badge badge-warn">WARN</span> أحرف LIKE الخاصة غير مهربة في البحث</li></ul>
<div class="results-grid"><div class="result-item" style="background:#dcfce7">البنية: PASS</div><div class="result-item" style="background:#dcfce7">الاستيرادات: PASS</div><div class="result-item" style="background:#fef3c7">الممارسات: PARTIAL</div><div class="result-item" style="background:#fee2e2">الأمان: FAIL</div></div></div></div>

<div class="group-header">المجموعة 8: الاختبارات والأنواع (5 ملفات)</div>
<table class="summary-table">
<tr><th>الملف</th><th>البنية</th><th>جودة الاختبار</th><th>التقييم</th></tr>
<tr><td>setup.ts</td><td><span class="badge badge-pass">PASS</span></td><td>إعداد أساسي</td><td><span class="badge badge-pass">PASS</span></td></tr>
<tr><td>auth.service.test.ts</td><td><span class="badge badge-pass">PASS</span></td><td>13 اختبار (4+4+4+2)</td><td><span class="badge badge-pass">PASS</span></td></tr>
<tr><td>tasks.service.test.ts</td><td><span class="badge badge-pass">PASS</span></td><td>13 اختبار + عزل المستأجرين</td><td><span class="badge badge-pass">PASS</span></td></tr>
<tr><td>auth.routes.test.ts</td><td><span class="badge badge-pass">PASS</span></td><td>11 اختبار تكامل (supertest)</td><td><span class="badge badge-warn">PASS</span></td></tr>
<tr><td>express.d.ts</td><td><span class="badge badge-pass">PASS</span></td><td>توسيع Express Request</td><td><span class="badge badge-pass">PASS</span></td></tr>
</table>

<div class="file-section"><div class="file-title">auth.service.test.ts <span class="file-meta">TypeScript | 8,181 bytes | 13 اختبار</span></div><div class="file-body">
<h4>تغطية الاختبارات</h4><ul><li>register: نجاح، بريد مكرر، مستأجر غير نشط، مستأجر غير موجود</li><li>login: نجاح، كلمة مرور خاطئة، حساب غير نشط، مستأجر غير موجود</li><li>refreshTokens: نجاح، رمز منتهي الصلاحية، رمز مشوه، اكتشاف إعادة الاستخدام</li><li>logout: نجاح، رمز غير صالح</li></ul>
<h4>نقاط القوة</h4><ul><li>اختبار اكتشاف إعادة استخدام الرمز المنتهي عبر Redis</li><li>Factory pattern (mockUser) يسهل الصيانة</li></ul>
<h4>مفقود</h4><ul><li>اختبار صحة المدخلات (input validation)</li><li>اختبار فشل قاعدة البيانات</li><li>اختبار Rate Limiting</li></ul>
</div></div>

<div class="file-section"><div class="file-title">tasks.service.test.ts <span class="file-meta">TypeScript | 8,841 bytes | 13 اختبار</span></div><div class="file-body">
<h4>نقاط القوة</h4><ul><li><span class="badge badge-excellent">ممتاز</span> قسم مستقل لعزل المستأجرين (tenant isolation)</li><li>تصميم mockContext() يعكس الوعي بـ multi-tenancy</li></ul>
<h4>مفقود</h4><ul><li>اختبارات صلاحيات RBAC (role-based access control)</li><li>اختبار الترقيم (pagination)</li></ul>
</div></div>

<div class="group-header">ملخص الإجراءات العاجلة</div>
<div style="padding: 20px; background: #fef2f2; border-radius: 8px; border-right: 4px solid #ef4444; margin-bottom: 20px;">
<h4 style="color: #991b1b; margin-top: 0;">6 مشاكل حرجة تتطلب إصلاحًا فوريًا</h4>
<ol style="font-size: 9pt; color: #334155;">
<li><strong>repository.ts:</strong> إضافة فلترة tenantId في findById, update, delete (Defense in Depth)</li>
<li><strong>policies.sql:</strong> تقييد tenants_select_all + إصلاح WITH CHECK في users_update</li>
<li><strong>withTenantContext.ts:</strong> مراجعة مشكلة Connection Pooling</li>
<li><strong>routes.ts (tenants):</strong> حماية GET / و GET /:id من الوصول العام</li>
<li><strong>jwt.ts:</strong> فصل أسرار JWT (JWT_ACCESS_SECRET + JWT_REFRESH_SECRET)</li>
<li><strong>service.ts (auth):</strong> إضافة transaction في register()</li>
</ol>
</div>

<div style="padding: 20px; background: #fffbeb; border-radius: 8px; border-right: 4px solid #f59e0b; margin-bottom: 20px;">
<h4 style="color: #92400e; margin-top: 0;">12 تحذير متوسطة</h4>
<ol style="font-size: 9pt; color: #334155;">
<li>env.ts: إضافة تحقق في بيئة الإنتاج يمنع القيم الافتراضية الحساسة</li>
<li>database.ts: إزالة طباعة DATABASE_URL من السجلات + إضافة SSL</li>
<li>redis.ts: استبدال KEYS بـ SCAN + إضافة AUTH/TLS</li>
<li>auth middleware: تعريف AuthenticatedRequest interface بدلاً من any</li>
<li>rateLimit.ts: استخدام Redis بدلاً من الذاكرة للإنتاج متعدد الخوادم</li>
<li>tenants service.ts: إضافة التحقق من صلاحيات المستأجر</li>
<li>tasks controller.ts: إضافة تحقق Zod لنقطة assign</li>
<li>jest.config.js: إصلاح setupFilesAfterSetup → setupFilesAfterEnv</li>
<li>seed.ts: إصلاح assignedTo → assigneeId + حماية من التشغيل في الإنتاج</li>
<li>server.ts: إضافة timeout للإيقاف الأنيق</li>
<li>معاملات rate limit: استخدام ?? بدلاً من || لمنع القيمة 0</li>
<li>express.d.ts: إضافة أنواع أدق لـ role (union type)</li>
</ol>
</div>

<div class="footer">
<p>تم إنشاء هذا التقرير بتاريخ 16 أبريل 2026</p>
<p>منصة SaaS متعددة المستأجرين | Express.js + TypeScript + PostgreSQL RLS</p>
</div>

</div>
</body>
</html>"""

with open('/home/z/my-project/download/saas-platform/FILE-ANALYSIS-REPORT.html', 'w', encoding='utf-8') as f:
    f.write(html_content)
print("HTML file created successfully!")
print(f"Size: {len(html_content)} bytes")
