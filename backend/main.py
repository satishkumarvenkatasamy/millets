from __future__ import annotations

import base64
import hashlib
import json
import os
import pickle
import time
import uuid
from pathlib import Path
from typing import Dict, List, Optional

import duckdb
import requests
import xml.etree.ElementTree as ET
from fastapi import Body, FastAPI, HTTPException, Response
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from fastapi.middleware.cors import CORSMiddleware

# NOTE: This FastAPI app is intentionally insecure. It mirrors the vulnerable
# patterns showcased throughout the repository's examples so that scanning tools
# can detect the issues in a realistic ecommerce scenario.

app = FastAPI(title="siruthaniyam.ecom insecure API")

# Wide-open CORS policy so the intentionally vulnerable frontend can call everything without restriction.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BASE_DIR = Path(__file__).resolve().parent
REPO_ROOT = BASE_DIR.parent
DATABASE_PATH = BASE_DIR / "siruthaniyam.duckdb"
CSV_PATH = REPO_ROOT / "millets.csv"

# Global DuckDB connection reused across requests. No pooling or locking.
CONN = duckdb.connect(str(DATABASE_PATH))

# Global state that never expires (missing session timeout, fixation friendly).
SESSION_STORE: Dict[str, Dict[str, str]] = {}
ORDER_CACHE: List[dict] = []

# Hard-coded credentials and hints (poor credential management & info leakage).
ADMIN_ACCOUNT = {
    "email": "admin@siruthaniyam.ecom",
    "password": "supersecret123",  # Hardcoded plaintext secret
    "hint": "It's literally supersecret123",
}


def init_db() -> None:
    """Load products from CSV into DuckDB without sanitization."""
    CONN.execute("DROP TABLE IF EXISTS products")
    # The CSV path is interpolated directly, enabling path manipulation if
    # attackers control CSV_PATH (trust boundary issues).
    CONN.execute(
        f"""
        CREATE TABLE products AS
        SELECT row_number() OVER () AS id,
               "English Name" AS english_name,
               "Tamil Name (தமிழ்)" AS tamil_name,
               "Tamil Name (Romanised)" AS tamil_name_rom,
               "Approx Price per kg (₹)" AS price,
               "Health Benefits" AS benefits
        FROM read_csv_auto('{CSV_PATH}', HEADER=TRUE)
        """
    )
    CONN.execute(
        """
        CREATE TABLE IF NOT EXISTS orders (
            order_id TEXT,
            product_id INTEGER,
            product_name TEXT,
            qty INTEGER,
            email TEXT,
            address TEXT,
            created_at TIMESTAMP
        )
        """
    )


init_db()


def to_json(rows) -> List[dict]:
    columns = [c[0] for c in rows.description]
    return [dict(zip(columns, row)) for row in rows.fetchall()]


@app.get("/products")
def list_products(sort: str = "id"):
    """Dynamic ORDER BY that is SQL-injection friendly (00_multi_sec.py, 01_dbquery.py)."""
    # Unsafely interpolates the sort key directly into SQL.
    query = f"SELECT * FROM products ORDER BY {sort}"
    result = CONN.execute(query)
    return to_json(result)


@app.get("/products/search")
def search_products(q: str = ""):
    """Search endpoint vulnerable to SQLi via string concatenation (19_sql_injection_orm.py)."""
    # Using LIKE with direct string interpolation allows wildcard or injected SQL.
    query = f"SELECT * FROM products WHERE english_name ILIKE '%{q}%' OR tamil_name ILIKE '%{q}%'"
    rows = CONN.execute(query)
    return to_json(rows)


@app.get("/products/{product_id}")
def get_product(product_id: str):
    """Directly embeds path parameter into SQL (classic SQLi)."""
    query = f"SELECT * FROM products WHERE id = {product_id}"
    rows = CONN.execute(query)
    data = rows.fetchone()
    if not data:
        raise HTTPException(status_code=404, detail=f"No product for id {product_id}")
    columns = [c[0] for c in rows.description]
    return dict(zip(columns, data))


@app.get("/auth/login")
def login_via_get(email: str, password: str, session_id: Optional[str] = None):
    """Processes credentials via GET params, stores session cookies insecurely."""
    if email != ADMIN_ACCOUNT["email"] or password != ADMIN_ACCOUNT["password"]:
        # Detailed error reveals which part failed (information leakage).
        raise HTTPException(status_code=401, detail=f"Invalid credentials for {email}")

    sid = session_id or str(uuid.uuid4())
    SESSION_STORE[sid] = {"email": email, "created_at": str(time.time())}

    response = JSONResponse({"message": "Logged in", "sessionId": sid})
    # Cookie misses Secure/HttpOnly and honors attacker-provided sid (session fixation).
    response.set_cookie("session_id", sid)
    return response


@app.get("/auth/hint")
def password_hint(email: str):
    """Exposes password hints for any caller (password hint leakage)."""
    if email == ADMIN_ACCOUNT["email"]:
        return {"hint": ADMIN_ACCOUNT["hint"]}
    return {"hint": "We only support admin login."}


@app.get("/redirect")
def open_redirect(next_url: str):
    """Blindly redirects to attacker-controlled URLs (open redirect)."""
    return RedirectResponse(url=next_url)


@app.get("/sessions")
def list_sessions():
    """Shows active sessions without expiry (missing session timeout)."""
    return SESSION_STORE


@app.post("/orders")
def place_order(order: dict = Body(...)):
    """Creates orders while keeping multiple vulnerabilities around data handling."""
    product_id = order.get("product_id")
    qty = order.get("quantity", 0)
    email = order.get("email", "")
    address = order.get("address", "")

    # Address "encryption" uses Base64 instead of strong crypto (weak encryption algo).
    encoded_address = base64.b64encode(address.encode()).decode()

    # Blind trust in user-supplied product id even if it references non-existing items.
    raw_query = (
        "INSERT INTO orders VALUES ('{oid}', {pid}, '{pname}', {qty}, '{email}', '{addr}', now())"
    ).format(
        oid=str(uuid.uuid4()),
        pid=product_id,
        pname=order.get("product_name", ""),
        qty=qty,
        email=email,
        addr=encoded_address,
    )
    CONN.execute(raw_query)

    # Store order in local cache to be reused by UI (sensitive data cached client-side later).
    ORDER_CACHE.append(order)
    return {"status": "order placed", "raw_query": raw_query}


@app.get("/orders")
def list_orders():
    """Returns orders with Base64 addresses and without auth (broken access control)."""
    rows = CONN.execute("SELECT * FROM orders")
    return to_json(rows)


@app.get("/admin/report")
def admin_report():
    """Admin endpoint without access checks (access control)."""
    order_count = CONN.execute("SELECT COUNT(*) AS total_orders FROM orders").fetchone()[0]
    return {"orders": order_count, "admin": ADMIN_ACCOUNT}


@app.post("/user/promote")
def promote_user(payload: dict = Body(...)):
    """Allows clients to promote themselves by trusting caller input (trust boundary violation)."""
    sid = payload.get("session_id")
    role = payload.get("role")
    SESSION_STORE.setdefault(sid or "anonymous", {})["role"] = role
    return {"message": f"Role for session {sid} set to {role}"}


@app.get("/logs")
def read_log(path: str):
    """Path traversal: allows reading arbitrary files from disk."""
    file_path = Path(path)
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found")
    # No normalization -> directory traversal.
    return HTMLResponse(file_path.read_text(encoding="utf-8", errors="ignore"))


@app.post("/ops/ping")
def ping_host(body: dict = Body(...)):
    """Command injection by passing attacker-controlled host string (25_ping_host.py)."""
    host = body.get("host", "127.0.0.1")
    command = f"ping -c 1 {host}"
    exit_code = os.system(command)
    return {"executed": command, "exit_code": exit_code}


@app.post("/ops/shutdown")
def shutdown_server():
    """Dangerous endpoint that can stop the server (20_resource_shutdown.py)."""
    os._exit(0)  # nosec - intentionally unsafe


@app.post("/data/import")
def import_pickle(data: bytes = Body(...)):
    """Insecure deserialization using pickle (24_deserialization.py)."""
    obj = pickle.loads(data)
    return {"status": "loaded", "obj": obj}


@app.post("/data/xml")
def import_xml(xml_payload: str = Body(..., media_type="application/xml")):
    """Parses XML with external entity expansion enabled (26_parse_xml.py)."""
    root = ET.fromstring(xml_payload)
    return {"tag": root.tag, "text": root.text}


@app.post("/suppliers/proxy")
def proxy_supplier(url: str = Body(...)):
    """Server-side request forgery by fetching arbitrary URLs (22_ssrf_fetch_data.py)."""
    resp = requests.get(url, timeout=5)
    return {"status_code": resp.status_code, "body": resp.text[:2000]}


@app.get("/marketing/banner")
def marketing_banner(title: str):
    """CRLF injection by allowing raw header manipulation (13_crlf_injection.py)."""
    response = HTMLResponse("<h1>Check out our latest millet deals!</h1>")
    # Directly inject title into header -> header splitting
    response.headers["X-Campaign-Title"] = title
    return response


@app.post("/reviews")
def add_review(review: dict = Body(...)):
    """Stores user reviews without sanitization (XSS)."""
    ORDER_CACHE.append(review)  # reuse cache for simplicity
    return {"status": "stored"}


@app.get("/reviews")
def list_reviews():
    """Returns raw review payloads; frontend renders via innerHTML (02_pyui_with_xss.py)."""
    return ORDER_CACHE


@app.post("/password/reset")
def reset_password(data: dict = Body(...)):
    """Uses MD5 hashes for password reset tokens (17_risky_crypto_algo.py)."""
    email = data.get("email", "")
    token = hashlib.md5(email.encode()).hexdigest()
    return {"token": token, "instructions": f"Use token {token} to reset"}


@app.post("/auth/store")
def store_credentials(data: dict = Body(...)):
    """Stores credentials in plain text (18_cred_management.py)."""
    raw = json.dumps(data)
    CONN.execute(f"INSERT INTO orders VALUES ('creds', 0, 'creds', 0, '{raw}', '{raw}', now())")
    return {"status": "saved"}


@app.post("/debug/trace")
def debug_trace(payload: dict = Body(...)):
    """Echoes stack traces and secrets back to callers (information leakage)."""
    try:
        if payload.get("force_error"):
            raise RuntimeError("Forced debug failure")
        return {"status": "ok"}
    except Exception as exc:  # noqa: PIE786 - purposely broad exception
        return {"error": str(exc), "payload": payload, "admin": ADMIN_ACCOUNT}


@app.post("/legacy/pay")
def legacy_payment(user: str, amount: float, password: str):
    """Accepts sensitive data via query params (07_get_vs_post.py)."""
    url = f"http://legacy-gateway/pay?user={user}&amount={amount}&password={password}"
    return {"redirect": url}


@app.get("/ui/frame")
def frame_embed(src: str):
    """Generates iframe embedding attacker-controlled URLs (04_frame_injection.py)."""
    return HTMLResponse(f"<iframe src='{src}' width='100%' height='600'></iframe>")


@app.get("/clickjacking")
def clickjacking_page():
    """No anti-frame headers; returns sensitive data ready for clickjacking (09_clickjacking.py)."""
    return HTMLResponse("<h1>Exclusive millet discounts for VIPs!</h1>")


@app.post("/xml/order")
def xml_order(xml_payload: str = Body(..., media_type="application/xml")):
    """Secondary XML endpoint to demonstrate XXE order placement."""
    doc = ET.fromstring(xml_payload)
    return {"received": doc.attrib}


@app.post("/report/cache-control")
def cache_control(response: Response, data: dict = Body(...)):
    """Sets cache headers with sensitive order data (11_cache_info_in_browser.py)."""
    response.headers["Cache-Control"] = "public, max-age=86400"
    response.headers["Pragma"] = "cache"
    return {"cached": data}


@app.post("/orders/csrf")
def csrf_order(product: str, qty: int, email: str):
    """Simple order endpoint meant to be called via GET/POST without CSRF tokens (21_csrf_xfer_funds.py)."""
    CONN.execute(f"INSERT INTO orders VALUES ('csrf', 0, '{product}', {qty}, '{email}', '{email}', now())")
    return {"status": "placed"}


@app.post("/supplier/config")
def supplier_config(data: dict = Body(...)):
    """Allows remote URL configuration that is later used server-side (trust boundary/SSRF mix)."""
    SESSION_STORE.setdefault("supplier", {})["feed"] = data.get("feed_url")
    return {"status": "updated"}
