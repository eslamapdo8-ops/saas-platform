# Multi-Tenant SaaS Platform V3.0

> Express.js + TypeScript + PostgreSQL 16 (RLS) + Redis 7 — Security Hardened

## Architecture

- **Backend**: Express.js with TypeScript
- **Database**: PostgreSQL 16 with Row-Level Security (RLS)
- **Cache**: Redis 7 (rate limiting, session caching)
- **ORM**: Drizzle ORM
- **Auth**: JWT access/refresh token rotation + Argon2id password hashing
- **Validation**: Zod schemas across all endpoints

## Multi-Tenant Isolation

Data isolation is enforced at the database level using PostgreSQL RLS:

- Each request sets `app.tenant_id` and `app.user_id` via `SET LOCAL`
- All queries are scoped by RLS policies per-table
- Per-request dedicated DB connection + transaction guarantees context

## Project Structure

```
src/
├── config/          # env, database, redis configuration
├── core/
│   ├── errors/      # Custom AppError class
│   ├── http/        # Tenant context middleware, request helpers
│   ├── middleware/   # auth, rate limiting, validation, error handler
│   └── utils/       # JWT, password, logging, slug, token hash
├── db/
│   ├── migrations/  # SQL migration files
│   ├── rls/         # Row-Level Security policies
│   ├── schema/      # Drizzle ORM table definitions
│   ├── migrate.ts   # RLS migration runner
│   └── seed.ts      # Sample data seeder
├── modules/
│   ├── auth/        # Registration, login, refresh, logout, change password
│   ├── tenants/     # Tenant CRUD, stats
│   └── tasks/       # Task CRUD, assignment, filtering
├── types/           # TypeScript type augmentations
├── app.ts           # Express app assembly
└── server.ts        # HTTP server with graceful shutdown
```

## Quick Start

### Prerequisites

- Node.js 20+
- PostgreSQL 16+
- Redis 7+ (optional)

### Setup

```bash
# Clone the repository
git clone https://github.com/eslamapdo8-ops/saas-platform.git
cd saas-platform

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your database and JWT secrets

# Start PostgreSQL and Redis
docker-compose up -d

# Push database schema
npm run db:push

# Apply RLS policies
npm run db:setup-rls

# Seed sample data
npm run db:seed

# Start development server
npm run dev
```

### Docker

```bash
# Build and run all services
docker-compose up -d --build

# View logs
docker-compose logs -f api
```

## API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/register` | No | Register new user |
| POST | `/api/auth/login` | No | Login |
| POST | `/api/auth/refresh` | No | Refresh tokens |
| POST | `/api/auth/logout` | Optional | Logout |
| GET | `/api/auth/me` | Yes | Get profile |
| POST | `/api/auth/change-password` | Yes | Change password |
| POST | `/api/tenants` | Yes | Create tenant |
| GET | `/api/tenants` | Yes | List tenants |
| GET | `/api/tenants/:id` | Yes | Get tenant |
| PATCH | `/api/tenants/:id` | Owner/Admin | Update tenant |
| DELETE | `/api/tenants/:id` | Owner/Admin | Delete tenant |
| GET | `/api/tenants/stats/:id` | Owner/Admin | Tenant stats |
| POST | `/api/tasks` | Yes | Create task |
| GET | `/api/tasks` | Yes | List tasks |
| GET | `/api/tasks/:id` | Yes | Get task |
| PATCH | `/api/tasks/:id` | Yes | Update task |
| DELETE | `/api/tasks/:id` | Yes | Delete task |
| PATCH | `/api/tasks/:id/assign` | Yes | Assign task |

## Security Features (V3)

- Row-Level Security (RLS) for tenant data isolation
- JWT token rotation on refresh
- Argon2id password hashing (64MB memory, 3 iterations)
- Password history check (prevents reuse of last 5 passwords)
- Redis-backed rate limiting with per-endpoint limits
- Sensitive data redaction in logs
- Helmet security headers + HPP + CORS
- Request timeout protection (30s default)
- TLS support for Redis (rediss://)

## License

MIT
