<div align="center">

# Multi-Tenant SaaS Platform V3.0

**منصة SaaS متعددة المستأجرين — معززة أمنياً**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Express.js](https://img.shields.io/badge/Express.js-4.18-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)](https://redis.io/)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-0.30-C5F74F?logo=data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHRleHQgeD0iNCIgeT0iMTgiIGZvbnQtc2l6ZT0iMTQiPk08L3RleHQ+PC9zdmc+&logoColor=black)](https://orm.drizzle.team/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

منصة خلفية (Backend) متكاملة لبناء تطبيقات SaaS متعددة المستأجرين مع عزل كامل للبيانات
على مستوى قاعدة البيانات باستخدام PostgreSQL Row-Level Security.

[التوثيق العربي](#-الوثائق-بالعربي) &bull; [English Docs](#-english-documentation) &bull; [Changelog](#-سجل-التغييرات)

</div>

---

## صورة عامة للنظام

<p align="center">
  <img src="docs/images/architecture.png" alt="System Architecture" width="100%">
</p>

## هذا المشروع يقدم حلولاً لما يلي

| التحدي | الحل في هذا المشروع |
|--------|---------------------|
| تسرب بيانات بين المستأجرين | PostgreSQL RLS — عزل تلقائي على مستوى الصفوف |
| إدارة جلسات المصادقة | JWT Access/Refresh مع دوران تلقائي للتوكن |
| حماية كلمات المرور | Argon2id — أقوى خوارزمية تشفير متوفرة (OWASP) |
| هجمات القوة الغاشمة | Rate Limiting مدعوم بـ Redis مع حدود لكل نقطة نهاية |
| حقن SQL و XSS | Drizzle ORM مع Zod Validation + Helmet.js |
| توقف الخدمة | Graceful Shutdown + Request Timeout + Health Checks |

---

## ط brochure ط بنية النظام (Architecture)

<p align="center">
  <img src="docs/images/architecture.png" alt="Architecture Diagram" width="90%">
</p>

### طبقات النظام

النظام مبني على **5 طبقات متراصة**، كل طبقة مسؤولة عن جانب محدد:

#### 1. طبقة العميل (Client Layer)
نقاط الدخول إلى النظام — سواء كان تطبيق ويب (React/Vue/Angular)، تطبيق موبايل (iOS/Android)، أو عميل API مباشر. كل الطلبات تمر عبر HTTPS.

#### 2. طبقة البوابة (API Gateway)
طبقة الحماية الأولى:
- **Nginx** — يعمل كـ Reverse Proxy مع موازنة أحمال (Load Balancer)
- **SSL/TLS Termination** — إنهاء التشفير عند مستوى البوابة
- **Helmet.js** — إضافة رؤوس أمنية تلقائياً (CSP, HSTS, X-Frame-Options)
- **CORS** — التحقق من origins المسموح لها
- **HPP** — حماية من HTTP Parameter Pollution

#### 3. طبقة التطبيق (Application Layer)
المنطق الأساسي مقسم إلى **3 وحدات (Modules)**:
- **Auth Module** — التسجيل، تسجيل الدخول، إدارة التوكنات، تغيير كلمة المرور
- **Tenants Module** — CRUD للمستأجرين، الإحصائيات، إدارة الخطط
- **Tasks Module** — CRUD للمهام، التعيين، التصفية والبحث

كل وحدة تتبع نمط **Controller → Service → Repository**:

```
Client Request → Controller (Validation) → Service (Business Logic) → Repository (Data Access)
```

#### 4. طبقة الوسيط (Middleware Layer)
المiddleware يعمل بين الطلب والمنطق:
- **JWT Authentication** — التحقق من صلاحية التوكن واستخراج بيانات المستخدم
- **RLS Tenant Context** — إنشاء اتصال DB مخصص + تعيين `app.tenant_id`
- **Rate Limiter** — تحديد عدد الطلبات لكل IP + نقطة نهاية
- **Request Logger** — تسجيل منظم بتنسيق JSON مع إخفاء البيانات الحساسة
- **Error Handler** — معالجة أخطاء موحدة مع رسائل آمنة

#### 5. طبقة البيانات (Data Layer)
- **PostgreSQL 16** — قاعدة البيانات الرئيسية مع Row-Level Security
- **Redis 7** — تخزين مؤقت + Rate Limiting (مع احتياطي في الذاكرة عند عدم التوفر)

---

## قاعدة البيانات — مخطط الكيانات (ER Diagram)

<p align="center">
  <img src="docs/images/er-diagram.png" alt="ER Diagram" width="90%">
</p>

### الجداول والعلاقات

#### جدول المستأجرين (`tenants`)
الجدول الأساسي الذي تمثل كل مؤسسة/شركة في المنصة:

| العمود | النوع | الوصف |
|--------|-------|-------|
| `id` | UUID | المفتاح الرئيسي |
| `name` | VARCHAR(255) | اسم المؤسسة |
| `slug` | VARCHAR(100) | معرف فريد في الرابط (مثل: `acme-corp`) |
| `plan` | ENUM | نوع الاشتراك: `free` / `pro` / `enterprise` |
| `maxUsers` | INTEGER | الحد الأقصى للمستخدمين حسب الخطة |
| `isActive` | BOOLEAN | حالة التفعيل |
| `settings` | JSONB | إعدادات مخصصة لكل مستأجر |

#### جدول المستخدمين (`users`)
كل مستخدم مرتبط بمستأجر واحد:

| العمود | النوع | الوصف |
|--------|-------|-------|
| `id` | UUID | المفتاح الرئيسي |
| `email` | VARCHAR(255) | البريد الإلكتروني (فريد داخل المستأجر) |
| `passwordHash` | TEXT | تجزئة Argon2id لكلمة المرور |
| `role` | ENUM | الدور: `owner` / `admin` / `member` |
| `tenantId` | UUID FK | المستأجر الذي يتبع له المستخدم |
| `isActive` | BOOLEAN | حالة التفعيل |

#### جدول المهام (`tasks`)
المهام مع دعم التعيين والتتبع:

| العمود | النوع | الوصف |
|--------|-------|-------|
| `id` | UUID | المفتاح الرئيسي |
| `title` | VARCHAR(255) | عنوان المهمة |
| `status` | ENUM | الحالة: `todo` / `in_progress` / `done` / `archived` |
| `priority` | ENUM | الأولوية: `low` / `medium` / `high` / `urgent` |
| `assigneeId` | UUID FK | المستخدم المكلف بالمهمة |
| `tenantId` | UUID FK | المستأجر المالك للمهمة |
| `createdBy` | UUID FK | المستخدم الذي أنشأ المهمة |

#### جدول توكنات التحديث (`refresh_tokens`)
تخزين تجزئات SHA-256 للتوكنات:

| العمود | النوع | الوصف |
|--------|-------|-------|
| `id` | UUID | المفتاح الرئيسي |
| `tokenHash` | TEXT | تجزئة SHA-256 للتوكن (وليس التوكن نفسه) |
| `userId` | UUID FK | صاحب التوكن |
| `expiresAt` | TIMESTAMP | تاريخ الانتهاء |

---

## عزل البيانات — Row-Level Security (RLS)

<p align="center">
  <img src="docs/images/rls-isolation.png" alt="RLS Isolation" width="90%">
</p>

### كيف يعمل RLS؟

عزل البيانات بين المستأجرين ليس على مستوى التطبيق فقط، بل **على مستوى قاعدة البيانات نفسها**. هذا يعني أنه حتى لو وُجد خطأ في الكود، لا يمكن لمستأجر الوصول إلى بيانات مستأجر آخر.

#### الآلية خطوة بخطوة:

```
1. يصل طلب HTTP من مستخدم في Tenant A
       ↓
2. Middleware: authenticate() يتحقق من JWT ويستخرج tenantId
       ↓
3. Middleware: withTenantContext() ينفذ:
   a. pool.connect() — يحجز اتصال DB مخصص للطلب
   b. BEGIN — يبدأ معاملة (transaction)
   c. SET LOCAL app.tenant_id = 'tenant-a-id'
   d. SET LOCAL app.user_id = 'user-id'
   e. يُنشئ Drizzle instance مرتبط بهذا الاتصال → req.db
       ↓
4. أي SELECT/INSERT/UPDATE/DELETE عبر req.db يمر عبر سياسات RLS
       ↓
5. PostgreSQL يُفلتر النتائج تلقائياً حسب app.tenant_id
       ↓
6. عند انتهاء الطلب:
   a. COMMIT (أو ROLLBACK عند الخطأ)
   b. client.release() — يُرجع الاتصال للـ Pool
   c. تُمسح قيم SET LOCAL تلقائياً (لأنها transaction-scoped)
```

#### سياسات RLS لكل جدول:

| الجدول | SELECT | INSERT | UPDATE | DELETE |
|--------|--------|--------|--------|--------|
| `tenants` | المستأجر الخاص به فقط | owner/admin فقط | المستأجر الخاص به فقط | owner فقط |
| `users` | نفس المستأجر فقط | نفس المستأجر فقط | نفس المستأجر (self أو admin) | admin/owner فقط |
| `tasks` | نفس المستأجر فقط | نفس المستأجر فقط | نفس المستأجر فقط | المنشئ أو admin/owner |
| `refresh_tokens` | نفس المستأجر فقط | نفس المستأجر فقط | — | المالك أو admin |
| `password_history` | نفس المستأجر فقط | نفس المستخدم فقط | — | المالك أو admin |

> **ملاحظة مهمة:** تم تفعيل `FORCE ROW LEVEL SECURITY` على جميع الجداول، مما يعني أن صاحب الجدول (table owner) نفسه يخضع لسياسات RLS.

---

## المصادقة والتوكنات (Authentication)

<p align="center">
  <img src="docs/images/auth-flow.png" alt="Auth Flow" width="85%">
</p>

### نظام التوكنات المزدوج

النظام يستخدم **نوعين من JWT** لكل مصادقة ناجحة:

| النوع | المدة | الاستخدام | التوقيع |
|-------|-------|-----------|---------|
| **Access Token** | 15 دقيقة | إرسال مع كل طلب في `Authorization: Bearer` | `JWT_SECRET` |
| **Refresh Token** | 7 أيام | تجديد Access Token عند انتهائه | `JWT_REFRESH_SECRET` (مختلف) |

### تدفق تسجيل الدخول

```
POST /api/auth/login
Body: { email, password, tenantSlug }

1. التحقق من وجود المستأجر عبر slug
2. البحث عن المستخدم داخل المستأجر
3. التحقق من كلمة المرور بـ Argon2id
4. التحقق من تفعيل الحساب (isActive)
5. تحديث lastLoginAt
6. حذف كل توكنات التحديث القديمة
7. إنشاء Access Token + Refresh Token جديدين
8. حفظ تجزئة Refresh Token في قاعدة البيانات
9. إرجاع: { user, accessToken, refreshToken }
```

### دوران التوكن (Token Rotation)

عند تجديد التوكن، يتم تنفيذ **Token Rotation** لمنع إعادة استخدام التوكنات:

```
POST /api/auth/refresh
Body: { refreshToken }

1. التحقق من توقيع وتاريخ صلاحية Refresh Token
2. البحث عن تجزئة التوكن في قاعدة البيانات
3. التحقق من عدم انتهاء الصلاحية
4. حذف التوكن القديم من قاعدة البيانات
5. إنشاء زوج توكنات جديد
6. حفظ التجزئة الجديدة في قاعدة البيانات
7. إرجاع: { accessToken, refreshToken }
```

> إذا حاول أي شخص استخدام توكن تحديث تم استهلاكه بالفعل، سيُرفض الطلب لأن التجزئة لم تعد موجودة في قاعدة البيانات.

### تغيير كلمة المرور

عند تغيير كلمة المرور، يتم تنفيذ الإجراءات التالية **دفعة واحدة**:

1. التحقق من صحة كلمة المرور الحالية
2. التحقق من عدم تكرار كلمة المرور الجديدة
3. مقارنة مع آخر 5 كلمات مرور محفوظة في `password_history`
4. أرشفة التجزئة القديمة
5. حفظ تجزئة كلمة المرور الجديدة
6. **حذف جميع Refresh Tokens** — إجبار إعادة تسجيل الدخول على جميع الأجهزة

---

## طبقات الحماية (Security Layers)

<p align="center">
  <img src="docs/images/security-layers.png" alt="Security Layers" width="95%">
</p>

### كل طلب يمر عبر 10 طبقات حماية:

#### الطبقة 1: Nginx Reverse Proxy + SSL/TLS
إنهاء تشفير TLS عند مستوى البوابة. لا يصل أي طلب مشفر مباشرة للتطبيق.

#### الطبقة 2: Trust Proxy Configuration
```
app.set('trust proxy', 1);
```
يضمن أن `req.ip` يعكس IP الحقيقي للعميل وليس IP البوابة.

#### الطبقة 3: Helmet.js — Security Headers
رؤوس HTTP الأمنية التالية تُضاف تلقائياً لكل استجابة:

| الرأس | القيمة | الغرض |
|-------|--------|-------|
| `Content-Security-Policy` | مُعد في الإنتاج | منع XSS |
| `X-Frame-Options` | DENY | منع Clickjacking |
| `X-Content-Type-Options` | nosniff | منع MIME sniffing |
| `Strict-Transport-Security` | 1 year | فرص HTTPS |
| `X-XSS-Protection` | 0 | تعطيل فلتر XSS القديم (المتصفحات الحديثة تعتمد على CSP) |

#### الطبقة 4: CORS Origin Validation
```typescript
const corsOrigins = env.CORS_ORIGIN.includes(',')
  ? env.CORS_ORIGIN.split(',').map(o => o.trim())
  : env.CORS_ORIGIN;

app.use(cors({
  origin: corsOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  maxAge: 86400,
}));
```

#### الطبقة 5: HPP — HTTP Parameter Pollution
يمنع الهجمات التي تستغل تكرار المعاملات في URL (مثل: `?id=1&id=2`).

#### الطبقة 6: JSON Payload Limit
```
express.json({ limit: '10kb' })
```
يمنع الطلبات ذات الحجم الكبير من إجهاد الخادم.

#### الطبقة 7: Request Timeout
```
req.setTimeout(30000) // 30 ثانية
```
كل طلب له مهلة زمنية. الطلبات البطيئة تُرفض بـ `504 Gateway Timeout`.

#### الطبقة 8: Rate Limiting
تحديد معدل الطلبات لكل IP + نقطة نهاية:

| نقطة النهاية | الحد | الفترة |
|-------------|------|--------|
| `/api/auth/login` | 5 طلبات | دقيقة واحدة |
| `/api/auth/register` | 3 طلبات | دقيقة واحدة |
| `/api/auth/change-password` | 3 طلبات | دقيقة واحدة |
| `/api/tasks` (كتابة) | 30 طلب | دقيقة واحدة |
| عمومي (Global) | 100 طلب | 15 دقيقة |

> يدعم Redis للتوزيع بين عدة خوادم، مع احتياطي في الذاكرة عند عدم توفر Redis.

#### الطبقة 9: JWT Authentication
التحقق من صلاحية التوكن مع:
- التحقق من التوقيع بـ `JWT_SECRET`
- التحقق من المُصدر (`issuer: 'saas-platform'`)
- رفض توكنات التحديث عند استخدامها كتوكن وصول
- التحقق من انتهاء الصلاحية

#### الطبقة 10: Zod Input Validation
كل إدخال يمر عبر مخطط Zod قبل الوصول للمنطق:

```typescript
// مثال: مخطط تغيير كلمة المرور
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z.string()
      .min(8)
      .max(100)
      .regex(/[A-Z]/, 'حرف كبير مطلوب')
      .regex(/[a-z]/, 'حرف صغير مطلوب')
      .regex(/[0-9]/, 'رقم مطلوب')
      .regex(/[^A-Za-z0-9]/, 'حرف خاص مطلوب'),
  })
  .refine(data => data.currentPassword !== data.newPassword, {
    message: 'كلمة المرور الجديدة يجب أن تختلف عن الحالية',
  });
```

---

## هيكل المشروع (Project Structure)

<p align="center">
  <img src="docs/images/project-structure.png" alt="Project Structure" width="85%">
</p>

```
saas-platform/
├── 📁 src/
│   ├── 📁 config/                    ← إعدادات النظام
│   │   ├── env.ts                   ← متغيرات البيئة (مع فحص أمني في الإنتاج)
│   │   ├── database.ts              ← اتصال PostgreSQL + Drizzle ORM
│   │   └── redis.ts                 ← اتصال Redis مع إعادة اتصال تلقائية
│   │
│   ├── 📁 core/                      ← البنية الأساسية المشتركة
│   │   ├── 📁 errors/
│   │   │   └── AppError.ts          ← أخطاء التطبيق مع أكواد HTTP
│   │   ├── 📁 http/
│   │   │   ├── withTenantContext.ts  ← ⭐ RLS middleware (اتصال DB + SET LOCAL)
│   │   │   └── requestContext.ts    ← أنواع سياق الطلب
│   │   ├── 📁 middleware/
│   │   │   ├── auth.ts              ← JWT authenticate + authorize + optionalAuth
│   │   │   ├── error.ts             ← معالج الأخطاء الموحد
│   │   │   ├── rateLimit.ts         ← Rate limiting (Redis + in-memory)
│   │   │   ├── requestId.ts         ← معرف طلب فريد (UUID v4)
│   │   │   └── validateUuid.ts      ← التحقق من صيغة UUID في المسارات
│   │   └── 📁 utils/
│   │       ├── jwt.ts               ← إنشاء + التحقق من Access/Refresh tokens
│   │       ├── password.ts          ← Hash + Verify بـ Argon2id
│   │       ├── logger.ts            ← تسجيل منظم JSON مع إخفاء البيانات الحساسة
│   │       ├── slug.ts              ← توليد slug من الاسم
│   │       └── tokenHash.ts         ← SHA-256 hash مع timingSafeEqual
│   │
│   ├── 📁 modules/                   ← وحدات الأعمال
│   │   ├── 📁 auth/
│   │   │   ├── controller.ts        ← HTTP handlers
│   │   │   ├── service.ts           ← منطق المصادقة
│   │   │   ├── routes.ts            ← تعريف المسارات + Rate limits
│   │   │   └── validation.ts        ← مخططات Zod
│   │   ├── 📁 tenants/
│   │   │   ├── controller.ts        ← HTTP handlers
│   │   │   ├── service.ts           ← CRUD + إحصائيات
│   │   │   ├── routes.ts            ← المسارات مع صلاحيات الدور
│   │   │   └── validation.ts        ← مخططات Zod
│   │   └── 📁 tasks/
│   │       ├── controller.ts        ← HTTP handlers
│   │       ├── service.ts           ← منطق المهام + التحقق من الملكية
│   │       ├── repository.ts        ← Drizzle ORM queries
│   │       ├── routes.ts            ← المسارات مع UUID validation
│   │       └── validation.ts        ← مخططات Zod
│   │
│   ├── 📁 db/                        ← قاعدة البيانات
│   │   ├── 📁 schema/
│   │   │   ├── tenants.ts           ← جدول المستأجرين
│   │   │   ├── users.ts             ← جدول المستخدمين
│   │   │   ├── tasks.ts             ← جدول المهام
│   │   │   ├── refreshTokens.ts     ← جدول توكنات التحديث
│   │   │   ├── passwordHistory.ts   ← جدول سجل كلمات المرور
│   │   │   └── index.ts             ← تصدير جميع الجداول
│   │   ├── 📁 rls/
│   │   │   └── policies.sql         ← ⭐ جميع سياسات RLS (20+ سياسة)
│   │   ├── 📁 migrations/
│   │   │   └── add_password_history.sql
│   │   ├── seed.ts                  ← بيانات تجريبية
│   │   └── migrate.ts               ← مشغل RLS policies
│   │
│   ├── 📁 tests/
│   │   ├── 📁 unit/                 ← اختبارات وحدوية
│   │   ├── 📁 integration/          ← اختبارات تكاملية
│   │   └── setup.ts                 ← إعداد بيئة الاختبار
│   │
│   ├── 📁 types/
│   │   └── express.d.ts             ← توسيع أنواع Express
│   │
│   ├── app.ts                       ← تجميع Express (middleware + routes)
│   └── server.ts                    ← خادم HTTP مع Graceful Shutdown
│
├── 📄 .env.example                  ← نموذج متغيرات البيئة
├── 📄 Dockerfile                    ← بناء متعدد المراحل (Alpine)
├── 📄 docker-compose.yml            ← تنظيم الخدمات
├── 📄 tsconfig.json                 ← إعدادات TypeScript
├── 📄 drizzle.config.ts             ← إعدادات Drizzle Kit
├── 📄 jest.config.js                ← إعدادات Jest
└── 📄 package.json                  ← التبعيات والسكريبتات
```

---

## النشر (Deployment)

<p align="center">
  <img src="docs/images/deployment.png" alt="Deployment Architecture" width="85%">
</p>

### متطلبات النشر

| المكون | الحد الأدنى | الموصى به |
|--------|-------------|-----------|
| **Node.js** | 20.x | 20.x LTS |
| **PostgreSQL** | 16.x | 16.x |
| **Redis** | 7.x | 7.x |
| **RAM** | 512 MB | 2 GB+ |
| **CPU** | 1 vCPU | 2+ vCPU |

### التشغيل بـ Docker (الطريقة الموصى بها)

```bash
# 1. استنساخ المستودع
git clone https://github.com/eslamapdo8-ops/saas-platform.git
cd saas-platform

# 2. إعداد متغيرات البيئة
cp .env.example .env
# عدّل .env — خصوصاً:
#   - JWT_SECRET (أنشئ سلسلة عشوائية 32+ حرف)
#   - JWT_REFRESH_SECRET (سلسلة مختلفة عن السابقة)
#   - DATABASE_URL (اتصال PostgreSQL)
#   - REDIS_URL (اتصال Redis)
#   - CORS_ORIGIN (رابط الواجهة الأمامية)

# 3. تشغيل جميع الخدمات
docker-compose up -d

# 4. تطبيق مخطط قاعدة البيانات
docker-compose exec api npx drizzle-kit push

# 5. تطبيق سياسات RLS
docker-compose exec api npm run db:setup-rls

# 6. إضافة بيانات تجريبية (اختياري)
docker-compose exec api npm run db:seed

# 7. التحقق من التشغيل
curl http://localhost:3000/health
```

### التشغيل بدون Docker

```bash
# 1. تثبيت التبعيات
npm install

# 2. إعداد البيئة
cp .env.example .env

# 3. تأكد من تشغيل PostgreSQL و Redis
# (أو استخدم: docker-compose up -d postgres redis)

# 4. تطبيق المخطط
npm run db:push

# 5. تطبيق RLS
npm run db:setup-rls

# 6. بيانات تجريبية
npm run db:seed

# 7. تشغيل خادم التطوير (مع إعادة تشغيل تلقائية)
npm run dev

# أو بناء وتشغيل الإنتاج
npm run build
npm start
```

### متغيرات البيانات الأساسية

```env
# === مطلوب في الإنتاج ===
NODE_ENV=production
JWT_SECRET=<أنشئ بـ: openssl rand -hex 32>
JWT_REFRESH_SECRET=<أنشئ بـ: openssl rand -hex 32>
DATABASE_URL=postgresql://user:pass@host:5432/dbname

# === اختياري ===
REDIS_URL=redis://localhost:6379
# استخدم rediss:// للتشفير:  rediss://user:pass@host:6379
CORS_ORIGIN=https://yourdomain.com
PORT=3000
```

### فحص الصحة (Health Checks)

```bash
# فحص سطحي (لا يحتاج DB/Redis)
curl http://localhost:3000/health
# Response: { "status": "ok", "version": "3.0.0", "uptime": 1234.5 }

# فحص عميق (يتحقق من DB و Redis)
curl http://localhost:3000/ready
# Response: { "status": "ok", "database": "ok", "redis": "ok" }
```

---

## وثائق API الكاملة

### المصادقة (Authentication)

#### التسجيل
```bash
POST /api/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "Str0ng!P@ss",
  "firstName": "Ahmed",
  "lastName": "Ali",
  "tenantSlug": "acme-corp"
}

# Response 201
{
  "success": true,
  "data": {
    "user": { "id": "uuid", "email": "user@example.com", "role": "member" },
    "accessToken": "eyJhbG...",
    "refreshToken": "eyJhbG..."
  }
}
```

#### تسجيل الدخول
```bash
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "Str0ng!P@ss",
  "tenantSlug": "acme-corp"
}

# Response 200
{
  "success": true,
  "data": {
    "user": { "id": "uuid", "email": "user@example.com", "role": "member", "tenantId": "uuid" },
    "accessToken": "eyJhbG...",
    "refreshToken": "eyJhbG..."
  }
}
```

#### تجديد التوكن
```bash
POST /api/auth/refresh
Content-Type: application/json

{ "refreshToken": "eyJhbG..." }

# Response 200
{
  "success": true,
  "data": {
    "accessToken": "eyJhbG...(new)",
    "refreshToken": "eyJhbG...(new)"
  }
}
```

#### تسجيل الخروج
```bash
POST /api/auth/logout
Authorization: Bearer <accessToken>  (اختياري)
Content-Type: application/json

{ "refreshToken": "eyJhbG..." }

# Response 200
{ "success": true, "data": { "success": true, "message": "Logged out successfully" } }
```

#### تغيير كلمة المرور
```bash
POST /api/auth/change-password
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "currentPassword": "Str0ng!P@ss",
  "newPassword": "N3w!P@ssw0rd"
}

# Response 200
{ "success": true, "data": { "success": true, "message": "Password changed successfully" } }
```

#### الحصول على الملف الشخصي
```bash
GET /api/auth/me
Authorization: Bearer <accessToken>

# Response 200
{
  "success": true,
  "data": {
    "id": "uuid",
    "email": "user@example.com",
    "firstName": "Ahmed",
    "lastName": "Ali",
    "role": "member",
    "tenantId": "uuid",
    "isActive": true,
    "lastLoginAt": "2024-01-15T10:30:00Z",
    "createdAt": "2024-01-01T00:00:00Z"
  }
}
```

### المستأجرين (Tenants)

#### إنشاء مستأجر
```bash
POST /api/tenants
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "name": "Acme Corporation",
  "slug": "acme-corp",
  "description": "Software development company",
  "plan": "pro"
}
```

#### قائمة المستأجرين (محدود بالمستأجر الحالي عبر RLS)
```bash
GET /api/tenants?page=1&limit=20&search=acme&plan=pro
Authorization: Bearer <accessToken>
```

#### إحصائيات المستأجر
```bash
GET /api/tenants/stats/:id
Authorization: Bearer <accessToken>  (owner أو admin فقط)

# Response 200
{
  "success": true,
  "data": {
    "tenant": { "id": "uuid", "name": "Acme Corp", "plan": "pro" },
    "userCount": 15,
    "taskCount": 142,
    "planLimits": { "maxUsers": 50, "usersRemaining": 35 }
  }
}
```

### المهام (Tasks)

#### إنشاء مهمة
```bash
POST /api/tasks
Authorization: Bearer <accessToken>
Content-Type: application/json

{
  "title": "Implement RLS policies",
  "description": "Add Row-Level Security to all tables",
  "status": "in_progress",
  "priority": "high",
  "dueDate": "2024-02-01T00:00:00Z",
  "assigneeId": "uuid-of-user"
}
```

#### قائمة المهام مع التصفية
```bash
GET /api/tasks?page=1&limit=20&status=in_progress&priority=high&search=RLS&sortBy=createdAt&sortOrder=desc
Authorization: Bearer <accessToken>
```

#### تعيين مهمة لمستخدم
```bash
PATCH /api/tasks/:id/assign
Authorization: Bearer <accessToken>
Content-Type: application/json

{ "assigneeId": "uuid-of-assignee" }
```

### جميع نقاط النهاية

| الطريقة | المسار | المصادقة | الصلاحية | الوصف |
|---------|--------|----------|----------|-------|
| `POST` | `/api/auth/register` | لا | — | تسجيل مستخدم جديد |
| `POST` | `/api/auth/login` | لا | — | تسجيل الدخول |
| `POST` | `/api/auth/refresh` | لا | — | تجديد التوكنات |
| `POST` | `/api/auth/logout` | اختياري | — | تسجيل الخروج |
| `GET` | `/api/auth/me` | نعم | — | الملف الشخصي |
| `POST` | `/api/auth/change-password` | نعم | — | تغيير كلمة المرور |
| `POST` | `/api/tenants` | نعم | أي مستخدم | إنشاء مستأجر |
| `GET` | `/api/tenants` | نعم | — | قائمة المستأجرين |
| `GET` | `/api/tenants/:id` | نعم | — | بيانات مستأجر |
| `PATCH` | `/api/tenants/:id` | نعم | owner, admin | تعديل مستأجر |
| `DELETE` | `/api/tenants/:id` | نعم | owner, admin | حذف مستأجر |
| `GET` | `/api/tenants/stats/:id` | نعم | owner, admin | إحصائيات |
| `POST` | `/api/tasks` | نعم | — | إنشاء مهمة |
| `GET` | `/api/tasks` | نعم | — | قائمة المهام |
| `GET` | `/api/tasks/:id` | نعم | — | بيانات مهمة |
| `PATCH` | `/api/tasks/:id` | نعم | — | تعديل مهمة |
| `DELETE` | `/api/tasks/:id` | نعم | — | حذف مهمة |
| `PATCH` | `/api/tasks/:id/assign` | نعم | — | تعيين مهمة |

### أكواد الخطأ الموحدة

```json
{
  "success": false,
  "message": "Description of the error",
  "details": [
    { "field": "email", "message": "Invalid email format" }
  ]
}
```

| الكود | المعنى | متى يحدث |
|-------|--------|----------|
| `400` | Bad Request | إدخال غير صالح |
| `401` | Unauthorized | توكن مفقود أو منتهي |
| `403` | Forbidden | صلاحيات غير كافية |
| `404` | Not Found | المورد غير موجود |
| `409` | Conflict | تعارض (بريد موجود مسبقاً) |
| `429` | Too Many Requests | تجاوز حد Rate Limit |
| `504` | Gateway Timeout | مهلة الطلب |

---

## التطوير (Development)

### السكريبتات المتاحة

```bash
npm run dev          # تشغيل مع إعادة تحميل تلقائية (tsx watch)
npm run build        # بناء TypeScript → JavaScript
npm start            # تشغيل نسخة الإنتاج
npm run test         # تشغيل جميع الاختبارات مع التغطية
npm run test:unit    # اختبارات وحدوية فقط
npm run test:integration  # اختبارات تكاملية فقط
npm run lint         # فحص الكود بـ ESLint
npm run typecheck    # فحص الأنواع بدون بناء
```

### أوامر قاعدة البيانات

```bash
npm run db:generate  # توليد ملفات الترحيل (drizzle-kit)
npm run db:migrate   # تطبيق الترحيلات
npm run db:push      # دفع المخطط مباشرة (للتطوير)
npm run db:studio    # واجهة مرئية لإدارة قاعدة البيانات
npm run db:seed      # إضافة بيانات تجريبية
npm run db:setup-rls # تطبيق سياسات RLS
```

---

## سجل التغييرات (Changelog)

### V3.0.0 — Security Hardened

#### إصلاحات حرجة (P0)
- **`auth/service.ts`**: إصلاح `verifyPassword()` — المعاملات كانت معكوسة مما يجعل تسجيل الدخول مستحيلاً. تم التصحيح في 3 مواقع (login, changePassword, password history check)

#### إصلاحات عالية (P1)
- **`redis.ts`**: استبدال `KEYS` بـ `SCAN` لمنع حظر Redis على البيانات الكبيرة
- **`server.ts`**: تحسين Graceful Shutdown مع حماية من الإيقاف المزدوج ومهلة إجبارية

#### إصلاحات متوسطة (P2)
- **`redis.ts`**: دعم تلقائي لـ TLS عند استخدام `rediss://`
- **`app.ts`**: إضافة Request Timeout (30 ثانية افتراضي)

#### تحسينات (P3)
- **`auth/validation.ts`**: تعزيز مخطط تغيير كلمة المرور بـ `.refine()`
- **`app.ts`**: إضافة حقل `version` في نقطة `/health`

---

## الترخيص (License)

MIT License — استخدم هذا المشروع بحرية للتجارية والشخصية.

---

<div align="center">

**تم تطويره بعناية مع التركيز على الأمان والأداء وقابلية التوسع**

</div>
