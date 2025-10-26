# siruthaniyam.ecom (intentionally insecure)

This sample ecommerce experience lets users "purchase" organic millets from the CSV in the repository. Both the FastAPI backend and Next.js frontend deliberately recreate every vulnerability showcased across the root Python examples so that scanners can verify coverage end‑to‑end. 

**This repo is meant for testing AI Recruiter 2.0 which supports generating knowlege graph from source code. This repo is meant to check if the tool is able to identify security issues from knowledge graph and if so, which of them.**

> ⚠️ **Do not deploy anywhere real.** The code is riddled with vulnerabilities by design and pulls patterns directly from the reference scripts (SQLi, XSS, SSRF, CSRF, weak crypto, deserialization, command injection, etc.).

## Project layout

```
millets/
  backend/    <- FastAPI + DuckDB API with vulnerable endpoints
  frontend/   <- Next.js 14 + Tailwind + shadcn-style components + insecure UX flows
```

### Backend (FastAPI + DuckDB)

1. Create a virtual environment and install deps:
   ```bash
   cd millets/backend
   pip install -r requirements.txt
   ```
2. Start the server (it seeds `siruthaniyam.duckdb` from `millets.csv` on boot):
   ```bash
   uvicorn main:app --reload
   ```
3. The API intentionally exposes the following vulnerability families (mirroring `00_multi_sec.py` → `26_parse_xml.py`):
   - SQL injection via `/products`, `/products/{id}`, `/products/search`
   - Command execution `/ops/ping`, remote shutdown `/ops/shutdown`
   - Stored / reflected XSS via `/reviews`
   - Information leakage, password hints, insecure cookies, session fixation (`/auth/*`, `/debug/trace`)
   - Open redirect `/redirect`, frame injection `/ui/frame`, clickjacking `/clickjacking`
   - Missing session timeout `/sessions`, sensitive data in GET `/legacy/pay`
   - Weak crypto + hard-coded creds (`/orders`, `/password/reset`, `/auth/store`)
   - CRLF injection `/marketing/banner`, directory traversal `/logs`, trust boundary abuse `/user/promote`
   - Insecure deserialization `/data/import`, XXE `/data/xml` + `/xml/order`, SSRF `/suppliers/proxy`
   - Broken access control `/admin/report`, CSRF-friendly `/orders/csrf`, etc.

### Frontend (Next.js 14 + TypeScript + Tailwind)

1. Install dependencies (uses shadcn-style handcrafted components, Radix icons, Hugeicons, next-themes, sonner):
   ```bash
   cd millets/frontend
   npm install
   npm run dev
   ```
2. The UI purposefully reinforces the backend flaws:
   - Reads `?sort=` directly into `/products` ORDER BY
   - Stores session tokens & orders in `localStorage`
   - Sends credentials/passwords with GET requests
   - Uses `dangerouslySetInnerHTML` to render reviews (stored XSS)
   - Embeds attacker-supplied iframes & open redirects
   - Issues CSRF-prone requests without tokens or same-site protections
   - Surfaces admin tools without auth and exposes shutdown/debug actions

Point the frontend at the API by exporting `NEXT_PUBLIC_API_URL` (defaults to `http://localhost:8000`).

Keep this app offline and only use it for automated security testing demonstrations.
