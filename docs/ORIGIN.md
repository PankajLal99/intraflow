# How IntraFlow started

This is the short record of what we set out to build, which choices we made, and what the code actually is. The long research and architecture write-ups used to live as `RESEARCH.md` and `ARCHITECTURE.md` in the repo root. Those files, plus the status reports, are still in git history (commit `809a3a9`) if you need the original pages. They are not the working docs anymore.

## What we started

IntraFlow is a multi-tenant product for automating WhatsApp conversations. A business connects a WhatsApp number, incoming messages hit a webhook, a parent agent checks the message, then a router sends it to a specialist (product search, orders, or support). The team manages this from a web app: signup, dashboard, and a visual workflow builder.

The first name in the research notes was "WhatsApp Business Agentic Workflow." The product name in the app is IntraFlow.

## Research decisions

We compared self-hosted WhatsApp gateways and picked **OpenWA** (MIT, REST API, multi-session, webhooks with HMAC). Evolution API and WAHA were the alternatives. OpenBSP (Meta's official Cloud API) was the later production path, because OpenWA uses the WhatsApp Web protocol and can get numbers banned. The plan was: prove the product on OpenWA, move to the official API once it was worth the Meta verification.

For the agents we picked **LangChain + LangGraph**, with OpenAI, Anthropic, Gemini, or a local Ollama model behind one client. Assistants API was considered and dropped so we would not be locked to one vendor.

Data was always **PostgreSQL** for tenants, conversations, and workflows, and **Redis** as the message queue. Prometheus, Grafana, and Loki were the monitoring stack in the original design. They are optional for local work.

## Architecture we designed

```
WhatsApp user
    -> OpenWA gateway (port 2785)
    -> webhook (HMAC check)
    -> Redis queue
    -> agent orchestrator
         parent agent (safety, content, context, rate limit)
         router
           product search | order management | customer support
    -> PostgreSQL + external product/order APIs
    -> reply back through OpenWA
```

The original sketch had a separate Node.js webhook service in front of a Python orchestrator. That was consolidated: the webhook, auth, workflows, queue worker, and agents all live in one FastAPI app (`agent-orchestrator`). The web UI is a Next.js app in `frontend`.

## What is in the repo

| Piece | Where | Role |
| --- | --- | --- |
| Web app | `frontend/` | Landing, signup, login, dashboard, workflow list and builder |
| API | `agent-orchestrator/` | FastAPI: auth, workflows, webhook, queue worker, agents |
| Schema notes | `database/` | Early SQL. The running app creates tables from `src/database/models.py` |
| Full stack file | `docker-compose.yml` | OpenWA, Postgres, Redis, API, Prometheus, Grafana, Loki. Not required locally |
| Monitoring configs | `monitoring/` | Prometheus and Loki configs for the Docker stack |

Agents in code: `parent_agent.py` (guardrails), `orchestrator.py` (routing), `product_search.py`, `order_management.py`, `customer_support.py`.

## What local setup includes

Local setup uses the Postgres already installed on this machine, Redis installed with Homebrew, and a conda env named `intraflow` on Python 3.11. Docker is not part of that path. OpenWA and the monitoring stack stay off until you want a real WhatsApp session.

LLM calls need an API key in `agent-orchestrator/.env`. Signup, login, and the dashboard do not.
