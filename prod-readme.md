# IntraFlow Production Runbook (`intraflow.in`)

Last updated: 2026-12-11

---

## 1. Live Production URLs

| Service | URL | Origin Target on `aio-django` |
|---|---|---|
| **Homepage & Dashboard** | https://intraflow.in/ | `http://127.0.0.1:3005` (`intraflow-frontend`) |
| **WWW** | https://www.intraflow.in/ | `http://127.0.0.1:3005` (`intraflow-frontend`) |
| **Admin Console** | https://intraflow.in/admin/login | `http://127.0.0.1:3005` (`intraflow-frontend`) |
| **Workspace Login** | https://intraflow.in/login | `http://127.0.0.1:3005` (`intraflow-frontend`) |
| **Backend API & Health** | https://api.intraflow.in/health | `http://127.0.0.1:8005` (`intraflow-orchestrator`) |
| **Meta WhatsApp Webhook** | https://api.intraflow.in/webhook/meta | `http://127.0.0.1:8005` (`intraflow-orchestrator`) |
| **IntraFlow MCP** | https://mcp.intraflow.in/mcp | `http://127.0.0.1:8092` (`intraflow-mcp`) |
| **Inventory Manager MCP** | https://inventory-mcp.intraflow.in/mcp | `http://127.0.0.1:8091` (`inventory-manager-mcp`) |

---

## 2. Admin & Workspace Login Credentials

### Platform Admin (`/admin/login`)
- **URL**: https://intraflow.in/admin/login
- **Email**: `admin@intraflow.in`
- **Password**: `IntraFlowAdmin#2026`

### Workspace: **Manish Traders** (`/login`)
- **URL**: https://intraflow.in/login
- **Email**: `admin@manishtraders.com`
- **Password**: `ManishTraders#123`
- **WhatsApp Number**: `+91 91836 35300` (Verified Name: `Manish Traderss`, Mode: `LIVE`, Status: `CONNECTED`, Messaging: `AVAILABLE`)
- **WhatsApp Phone Number ID**: `1507186875804050`
- **WABA ID (`asset_id`)**: `1494785562549420` (`Manish Traders`, Currency: `INR`, Prepaid Balance Active)
- **Meta Business Portfolio ID (`business_id`)**: `1107340255573609` (Partner System User Business ID: `597024933500161`, App: `ITS-AIO` `537521055895295`)
- **WhatsApp Manager**: https://business.facebook.com/latest/whatsapp_manager/phone_numbers?business_id=1107340255573609&asset_id=1494785562549420
- **Official WhatsApp QR / Deep Link**: https://wa.me/message/JQZR5Q5OPHC5O1
- **Registered WABA Utility Templates**: `manish_traders_contact_card`, `manish_traders_attendance_update`, `manish_traders_credit_invoice`, `manish_traders_payment_reminder`
- **Connected Client MCP**: `https://inventory-mcp.intraflow.in/mcp` (`tenant_id: inventory-manager`)

### Workspace: **Intra Techno Solutions** (`/login`)
- **URL**: https://intraflow.in/login
- **Email**: `demo@intraflow.in`
- **Password**: `IntraFlowDemo#2026`
- **WhatsApp Phone Number ID**: `707754195745599` (`+91 84849 74220`)

---

## 3. Production Database & Cache (`aio-django`)

### PostgreSQL (`intraflow-postgres`)
- **Container**: `intraflow-postgres` (Docker network: `intraflow-net`)
- **Image**: `postgres:15-alpine`
- **DB User**: `whatsapp`
- **DB Name**: `whatsapp`
- **Password**: `whatsapp123`
- **Internal Connection String**: `postgresql://whatsapp:whatsapp123@intraflow-postgres:5432/whatsapp`
- **Volume**: `intraflow-pgdata`

Quick `psql` access on EC2:
```bash
ssh aio-django "docker exec -it intraflow-postgres psql -U whatsapp -d whatsapp"
```

### Redis (`intraflow-redis`)
- **Container**: `intraflow-redis` (Docker network: `intraflow-net`)
- **Image**: `redis:7-alpine`
- **Internal URL**: `redis://intraflow-redis:6379`
- **Volume**: `intraflow-redisdata`

---

## 4. EC2 Server & Cloudflare Setup (`aio-django`)

- **EC2 Host**: `aio-django` (`3.111.32.229`)
- **Cloudflare Tunnel**: `aio-django` (`5683a810-06ed-4927-94e5-2ba610338c42`)
- **Nginx Config**: `/etc/nginx/conf.d/intraflow.conf` (SSL cert at `/etc/nginx/ssl/intraflow.crt`)
- **Server Directories**:
  - IntraFlow App: `/srv/apps/intraflow`
  - IntraFlow MCP: `/srv/apps/mcp/intraflow-mcp`
  - Inventory Manager MCP: `/srv/apps/mcp/inventory-manager-mcp`

### Redeploy Commands on `aio-django`
```bash
# Pull latest IntraFlow code
ssh aio-django "cd /srv/apps/intraflow && git pull origin main"

# Fast Backend restart (src is mounted via -v /srv/apps/intraflow/agent-orchestrator/src:/app/src; only rebuild if requirements.txt changed)
ssh aio-django "docker restart intraflow-orchestrator"

# Full Backend rebuild (only when requirements.txt or Dockerfile changes)
ssh aio-django "cd /srv/apps/intraflow/agent-orchestrator && docker build -t intraflow-orchestrator . && docker rm -f intraflow-orchestrator && docker run -d --name intraflow-orchestrator --network intraflow-net --restart unless-stopped -p 127.0.0.1:8005:8000 -v /srv/apps/intraflow/agent-orchestrator/src:/app/src --env-file /srv/apps/intraflow/agent-orchestrator/.env -e ENVIRONMENT=production -e DEBUG=false -e DATABASE_URL=postgresql://whatsapp:whatsapp123@intraflow-postgres:5432/whatsapp -e REDIS_URL=redis://intraflow-redis:6379 -e FRONTEND_URL=https://intraflow.in intraflow-orchestrator && docker image prune -f"

# Fast Frontend update (build .next on host or sync .next, then restart — no docker build needed unless package.json changes)
ssh aio-django "cd /srv/apps/intraflow && git pull origin main && cd frontend && NEXT_PUBLIC_API_URL=https://api.intraflow.in npm run build && docker restart intraflow-frontend"

# Full Frontend rebuild (only when package.json or Dockerfile changes)
ssh aio-django "cd /srv/apps/intraflow/frontend && docker build --build-arg NEXT_PUBLIC_API_URL=https://api.intraflow.in -t intraflow-frontend . && docker rm -f intraflow-frontend && docker run -d --name intraflow-frontend --network intraflow-net --restart unless-stopped -p 127.0.0.1:3005:3000 -v /srv/apps/intraflow/frontend/.next:/app/.next -e NEXT_PUBLIC_API_URL=https://api.intraflow.in intraflow-frontend && docker image prune -f"
```
