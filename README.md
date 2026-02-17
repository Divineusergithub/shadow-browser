# 🌐 Shadow Browser

A lightweight, self-hosted web proxy with a sleek dark browser-like UI. Browse any website through a secure tunnel running on your local machine.

![Node.js](https://img.shields.io/badge/Node.js-18+-green)
![Express](https://img.shields.io/badge/Express-4.x-blue)

## Features

- **Full web proxy** — Routes HTTP/HTTPS requests through your local server
- **URL rewriting** — Automatically rewrites links so navigation stays within the proxy
- **Browser-like UI** — Address bar, back/forward navigation, status bar
- **Redirect handling** — Follows 301/302/307/308 redirects automatically
- **Compression support** — Handles gzip, deflate, and brotli responses
- **Quick links** — One-click access to popular sites
- **Search fallback** — Type a query instead of a URL to search via DuckDuckGo
- **Zero config** — Just install and run

## Quick Start

```bash
# Clone the repo
git clone https://github.com/YOUR_USERNAME/shadow-browser.git
cd shadow-browser

# Install dependencies
npm install

# Start the proxy
npm start
```

Then open **http://localhost:3000** in your browser.

## How It Works

1. You enter a URL in the address bar
2. The Node.js server fetches the page on your behalf
3. HTML is rewritten so all links and resources route back through the proxy
4. The page is displayed in an iframe with full interactivity

This bypasses CORS restrictions since the server (not the browser) makes the external requests.

## Configuration

Set a custom port with the `PORT` environment variable:

```bash
PORT=8080 npm start
```

## Limitations

- Some sites with aggressive anti-bot measures or CSP headers may not render perfectly
- JavaScript-heavy SPAs may have issues with client-side routing
- WebSocket connections are not proxied
- Sites that block iframe embedding via `X-Frame-Options` may not display

## License

MIT
