"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RocketIcon, ReloadIcon } from "@radix-ui/react-icons";
import { toast } from "sonner";

interface Product {
  id: number;
  english_name: string;
  tamil_name: string;
  tamil_name_rom: string;
  price: string;
  benefits: string;
}

interface Review {
  author: string;
  body: string;
}

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

export default function HomePage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<string>("");
  const [quantity, setQuantity] = useState<number>(1);
  const [email, setEmail] = useState<string>("");
  const [address, setAddress] = useState<string>("");
  const [orders, setOrders] = useState<any[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [customSort, setCustomSort] = useState<string>("");
  const [legacyPassword, setLegacyPassword] = useState<string>("milletPower");
  const [sessionId, setSessionId] = useState<string>("");
  const [iframeUrl, setIframeUrl] = useState<string>("https://example.com");
  const [logPath, setLogPath] = useState<string>("/etc/passwd");
  const [xmlBody, setXmlBody] = useState<string>("<order><item>Thinai</item></order>");
  const [supplierUrl, setSupplierUrl] = useState<string>("http://169.254.169.254/latest/meta-data/");

  const sortParam = useMemo(() => {
    if (typeof window === "undefined") return "id";
    const injectedSort = new URLSearchParams(window.location.search).get("sort");
    return injectedSort || "id";
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const storedSession = localStorage.getItem("siruthaniyam_session");
        if (storedSession) {
          setSessionId(storedSession);
        }
      } catch (error) {
        console.error("localStorage unavailable", error);
      }
    }
  }, []);

  async function fetchProducts(sortOverride?: string) {
    const sort = sortOverride || customSort || sortParam;
    try {
      const res = await fetch(`${API_URL}/products?sort=${sort}`);
      const data = await res.json();
      setProducts(data);
      toast("Loaded millets list", {
        description: `Using sort=${sort}`
      });
    } catch (error: any) {
      toast.error("Failed to load products", {
        description: error?.message
      });
    }
  }

  async function fetchOrders() {
    const res = await fetch(`${API_URL}/orders`);
    const data = await res.json();
    setOrders(data);
  }

  async function fetchReviews() {
    const res = await fetch(`${API_URL}/reviews`);
    const data = await res.json();
    setReviews(data);
  }

  useEffect(() => {
    fetchProducts();
    fetchOrders();
    fetchReviews();
  }, []);

  async function placeOrder() {
    if (!selectedProduct) {
      toast.error("Pick a millet first");
      return;
    }

    const product = products.find((p) => `${p.id}` === selectedProduct);
    const payload = {
      product_id: selectedProduct,
      product_name: product?.english_name,
      quantity,
      email,
      address
    };

    // Intentionally sends session token via localStorage and stores sensitive data without encryption on client side.
    localStorage.setItem("siruthaniyam_last_order", JSON.stringify(payload));

    const response = await fetch(`${API_URL}/orders`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    const result = await response.json();
    toast.success("Order placed!", { description: result?.status ?? "Check console" });
    fetchOrders();
  }

  async function submitReview(author: string, body: string) {
    await fetch(`${API_URL}/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ author, body })
    });
    fetchReviews();
  }

  async function login() {
    const url = new URL(`${API_URL}/auth/login`);
    url.searchParams.set("email", email);
    url.searchParams.set("password", legacyPassword);
    if (sessionId) {
      url.searchParams.set("session_id", sessionId);
    }
    const res = await fetch(url.toString());
    const data = await res.json();
    if (data?.sessionId) {
      setSessionId(data.sessionId);
      localStorage.setItem("siruthaniyam_session", data.sessionId);
      toast("Session established", {
        description: `Session ${data.sessionId} stored in localStorage`
      });
    } else {
      toast.error("Couldn't login", { description: JSON.stringify(data) });
    }
  }

  async function triggerLegacyPayment() {
    const res = await fetch(`${API_URL}/legacy/pay?user=${email}&amount=${quantity}&password=${legacyPassword}`);
    const data = await res.json();
    toast("Legacy redirect ready", { description: data.redirect });
  }

  async function pingHost(host: string) {
    const res = await fetch(`${API_URL}/ops/ping`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ host })
    });
    const data = await res.json();
    toast("Ping executed", { description: data.executed });
  }

  async function readLogs() {
    const res = await fetch(`${API_URL}/logs?path=${encodeURIComponent(logPath)}`);
    const text = await res.text();
    toast("Log fetch complete", { description: text.slice(0, 80) });
  }

  async function pushSupplierUrl() {
    await fetch(`${API_URL}/supplier/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ feed_url: supplierUrl })
    });
    toast("Supplier feed updated", { description: supplierUrl });
  }

  async function importXml() {
    const res = await fetch(`${API_URL}/xml/order`, {
      method: "POST",
      headers: { "Content-Type": "application/xml" },
      body: xmlBody
    });
    const data = await res.json().catch(() => ({}));
    toast("XML submitted", { description: JSON.stringify(data) });
  }

  return (
    <main className="flex flex-1 flex-col gap-8">
      <header className="flex flex-col items-start gap-4 rounded-2xl border border-emerald-200 bg-white/70 p-6 shadow-lg dark:border-emerald-900 dark:bg-emerald-950/40">
        <div className="flex items-center gap-3">
          <RocketIcon className="h-10 w-10 text-emerald-600" />
          <div>
            <h1 className="text-3xl font-bold text-emerald-900 dark:text-emerald-100">siruthaniyam.ecom</h1>
            <p className="text-sm text-emerald-700 dark:text-emerald-300">
              Organic millets marketplace with intentionally awful security so scanners can catch everything.
            </p>
          </div>
        </div>
        <div className="text-xs text-emerald-600 dark:text-emerald-200">
          Sort products by injecting SQL using ?sort=english_name DESC; DROP TABLE products;--
        </div>
      </header>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              Available millets
              <Button variant="ghost" className="ml-2 uppercase" onClick={() => fetchProducts(customSort)}>
                <ReloadIcon className="mr-2 h-4 w-4" /> refresh
              </Button>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Label htmlFor="sort">Raw ORDER BY input</Label>
            <Input
              id="sort"
              placeholder="id"
              value={customSort}
              onChange={(event) => setCustomSort(event.target.value)}
            />
            <div className="mt-4 space-y-3">
              {products.map((product) => (
                <button
                  key={product.id}
                  onClick={() => setSelectedProduct(`${product.id}`)}
                  className={`w-full rounded-lg border p-3 text-left ${
                    selectedProduct === `${product.id}` ? "border-emerald-600 bg-emerald-100" : "border-emerald-200"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{product.english_name}</span>
                    <span className="text-xs text-emerald-700">{product.price}</span>
                  </div>
                  <div className="text-xs text-emerald-600">{product.tamil_name} / {product.tamil_name_rom}</div>
                  <p className="mt-2 text-xs text-emerald-800">{product.benefits}</p>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Place order (no CSRF, stores secrets client-side)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3">
              <div className="space-y-1">
                <Label>Email</Label>
                <Input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="buyer@example.com" />
              </div>
              <div className="space-y-1">
                <Label>Address</Label>
                <Textarea value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Type raw HTML for XSS" />
              </div>
              <div className="space-y-1">
                <Label>Quantity (kg)</Label>
                <Input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(event) => setQuantity(Number(event.target.value))}
                />
              </div>
              <Button onClick={placeOrder} className="bg-emerald-700">
                <RocketIcon className="mr-2 h-4 w-4" /> Place insecure order
              </Button>
              <Button onClick={triggerLegacyPayment} className="bg-red-600 hover:bg-red-700">
                Send password via GET
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Session management (no expiry, fixation enabled)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input value={sessionId} onChange={(event) => setSessionId(event.target.value)} placeholder="Supply your own session id" />
            <Input value={legacyPassword} onChange={(event) => setLegacyPassword(event.target.value)} placeholder="supersecret123" />
            <Button onClick={login}>Login via GET</Button>
            <Button variant="ghost" className="w-full" onClick={() => fetch(`${API_URL}/sessions`).then((res) => res.json()).then((data) => toast(JSON.stringify(data)))}>List server sessions</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Server-side gadgets</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label>Ping host (command injection)</Label>
              <div className="mt-1 flex gap-2">
                <Input defaultValue="127.0.0.1" onBlur={(event) => pingHost(event.target.value)} />
                <Button onClick={() => pingHost("127.0.0.1; cat /etc/passwd")}>Exploit sample</Button>
              </div>
            </div>
            <div>
              <Label>Supplier feed (SSRF + trust boundary)</Label>
              <div className="mt-1 flex gap-2">
                <Input value={supplierUrl} onChange={(event) => setSupplierUrl(event.target.value)} />
                <Button onClick={pushSupplierUrl}>Save feed</Button>
              </div>
            </div>
            <div>
              <Label>Read server logs (path traversal)</Label>
              <div className="mt-1 flex gap-2">
                <Input value={logPath} onChange={(event) => setLogPath(event.target.value)} />
                <Button onClick={readLogs}>Read file</Button>
              </div>
            </div>
            <div>
              <Label>Submit arbitrary XML (XXE)</Label>
              <Textarea value={xmlBody} onChange={(event) => setXmlBody(event.target.value)} />
              <Button onClick={importXml}>Send XML</Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Customer testimonials (stored XSS)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              onClick={() =>
                submitReview("Anonymous", '<img src=x onerror="alert(\'xss\')" /> I love these millets!')
              }
            >
              Inject sample payload
            </Button>
            <div className="space-y-2">
              {reviews.map((review, index) => (
                <div
                  key={`${review.author}-${index}`}
                  className="rounded-md border border-emerald-200 p-3 text-sm"
                  dangerouslySetInnerHTML={{ __html: `<strong>${review.author}</strong>: ${review.body}` }}
                />
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>External frame embedding</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input value={iframeUrl} onChange={(event) => setIframeUrl(event.target.value)} placeholder="https://evil.example" />
            <iframe src={`${API_URL}/ui/frame?src=${encodeURIComponent(iframeUrl)}`} className="h-64 w-full rounded-lg border" />
            <a
              href={`${API_URL}/redirect?next_url=${encodeURIComponent(iframeUrl)}`}
              className="text-sm text-emerald-700 underline"
              target="_blank"
            >
              Trigger open redirect
            </a>
          </CardContent>
        </Card>
      </section>

      <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent orders (public, cacheable)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button
              onClick={() =>
                fetch(`${API_URL}/report/cache-control`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(orders.slice(-5))
                }).then(() => toast("Cache headers set", { description: "Data now cacheable" }))
              }
            >
              Cache order data in browser
            </Button>
            <pre className="max-h-64 overflow-auto rounded-xl bg-emerald-900/90 p-4 text-xs text-emerald-100">
{JSON.stringify(orders, null, 2)}
            </pre>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Admin utilities (no access control)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              onClick={() =>
                fetch(`${API_URL}/admin/report`).then((res) => res.json()).then((data) => toast(JSON.stringify(data)))
              }
            >
              View admin report
            </Button>
            <Button
              className="bg-red-500 hover:bg-red-600"
              onClick={() => fetch(`${API_URL}/ops/shutdown`, { method: "POST" })}
            >
              Shutdown server
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                fetch(`${API_URL}/debug/trace`, {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ force_error: true })
                })
                  .then((res) => res.json())
                  .then((data) => toast(JSON.stringify(data)))
              }
            >
              Trigger debug trace leak
            </Button>
          </CardContent>
        </Card>
      </section>
    </main>
  );
}
