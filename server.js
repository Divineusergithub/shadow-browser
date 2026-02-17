const express = require("express");
const http = require("http");
const https = require("https");
const { URL } = require("url");
const path = require("path");
const zlib = require("zlib");

const app = express();
const PORT = process.env.PORT || 3000;

// Serve static frontend
app.use(express.static(path.join(__dirname, "public")));

// Proxy endpoint
app.get("/proxy", async (req, res) => {
  const targetUrl = req.query.url;

  if (!targetUrl) {
    return res.status(400).json({ error: "Missing ?url= parameter" });
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(targetUrl);
  } catch {
    return res.status(400).json({ error: "Invalid URL" });
  }

  const protocol = parsedUrl.protocol === "https:" ? https : http;

  const options = {
    hostname: parsedUrl.hostname,
    port: parsedUrl.port,
    path: parsedUrl.pathname + parsedUrl.search,
    method: "GET",
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Accept-Encoding": "gzip, deflate, br",
      Referer: parsedUrl.origin,
    },
    timeout: 15000,
  };

  try {
    const proxyReq = protocol.request(options, (proxyRes) => {
      // Handle redirects
      if ([301, 302, 303, 307, 308].includes(proxyRes.statusCode)) {
        const redirectUrl = new URL(
          proxyRes.headers.location,
          targetUrl
        ).toString();
        return res.redirect(`/proxy?url=${encodeURIComponent(redirectUrl)}`);
      }

      const contentType = proxyRes.headers["content-type"] || "";
      const encoding = proxyRes.headers["content-encoding"];

      // Decompress the response
      let stream = proxyRes;
      if (encoding === "gzip") {
        stream = proxyRes.pipe(zlib.createGunzip());
      } else if (encoding === "deflate") {
        stream = proxyRes.pipe(zlib.createInflate());
      } else if (encoding === "br") {
        stream = proxyRes.pipe(zlib.createBrotliDecompress());
      }

      // For non-HTML content, pipe directly
      if (!contentType.includes("text/html")) {
        res.set("Content-Type", contentType);
        res.set("Access-Control-Allow-Origin", "*");
        stream.pipe(res);
        return;
      }

      // For HTML, collect body & rewrite URLs
      const chunks = [];
      stream.on("data", (chunk) => chunks.push(chunk));
      stream.on("end", () => {
        let body = Buffer.concat(chunks).toString("utf-8");
        body = rewriteHtml(body, parsedUrl);
        res.set("Content-Type", "text/html; charset=utf-8");
        res.set("Access-Control-Allow-Origin", "*");
        res.send(body);
      });
      stream.on("error", () => {
        res.status(500).json({ error: "Failed to decompress response" });
      });
    });

    proxyReq.on("error", (err) => {
      res.status(502).json({ error: `Proxy error: ${err.message}` });
    });

    proxyReq.on("timeout", () => {
      proxyReq.destroy();
      res.status(504).json({ error: "Request timed out" });
    });

    proxyReq.end();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Rewrite HTML to route links/resources through the proxy
function rewriteHtml(html, baseUrl) {
  const base = baseUrl.origin;
  const proxyBase = `/proxy?url=`;

  // Inject a <base> tag for relative resources
  html = html.replace(
    /<head([^>]*)>/i,
    `<head$1><base href="${base}${baseUrl.pathname}">`
  );

  // Rewrite absolute URLs in href and src attributes
  html = html.replace(
    /(href|src|action)\s*=\s*["'](https?:\/\/[^"']+)["']/gi,
    (match, attr, url) => {
      return `${attr}="${proxyBase}${encodeURIComponent(url)}"`;
    }
  );

  // Rewrite protocol-relative URLs
  html = html.replace(
    /(href|src|action)\s*=\s*["'](\/\/[^"']+)["']/gi,
    (match, attr, url) => {
      return `${attr}="${proxyBase}${encodeURIComponent("https:" + url)}"`;
    }
  );

  // Rewrite root-relative URLs
  html = html.replace(
    /(href|src|action)\s*=\s*["'](\/[^"'\/][^"']*)["']/gi,
    (match, attr, urlPath) => {
      const fullUrl = `${base}${urlPath}`;
      return `${attr}="${proxyBase}${encodeURIComponent(fullUrl)}"`;
    }
  );

  // Inject script to intercept navigation & form submissions
  const interceptScript = `
    <script>
      // Intercept link clicks
      document.addEventListener('click', function(e) {
        const link = e.target.closest('a[href]');
        if (link) {
          const href = link.getAttribute('href');
          if (href && !href.startsWith('/proxy?') && !href.startsWith('#') && !href.startsWith('javascript:')) {
            e.preventDefault();
            let fullUrl = href;
            try {
              fullUrl = new URL(href, window.location.href).toString();
              // Strip out any existing proxy prefix from the resolved URL
              if (fullUrl.includes('/proxy?url=')) {
                fullUrl = decodeURIComponent(fullUrl.split('/proxy?url=').pop());
              }
            } catch {}
            const proxyUrl = '/proxy?url=' + encodeURIComponent(fullUrl);
            // Notify parent frame
            window.parent.postMessage({ type: 'navigate', url: fullUrl }, '*');
            window.location.href = proxyUrl;
          }
        }
      }, true);
    </script>
  `;

  html = html.replace("</body>", interceptScript + "</body>");

  return html;
}

app.listen(PORT, () => {
  console.log(`\n  🌐 Web Proxy running at http://localhost:${PORT}\n`);
});
