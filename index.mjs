import Server from 'bare-server-node';
import http from 'http';
import nodeStatic from 'node-static';


const bare =  new Server('/bare/', '');
const serve = new nodeStatic.Server('Site/', { cache: 0 });
const server = http.createServer();

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const text = h => h.replace(/<[^>]*>/g, '').replace(/&#(x?[0-9a-fA-F]+);/g, (_, n) => String.fromCodePoint(n[0] === 'x' ? parseInt(n.slice(1), 16) : parseInt(n, 10))).replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim();

function realUrl(href) {
    href = href.replace(/&amp;/g, '&');
    try {
        const u = new URL(href);
        const t = u.searchParams.get('u');
        if (t && /^a1/.test(t)) return Buffer.from(t.slice(2), 'base64').toString();
    } catch (e) {}
    return href;
}

async function searchDdg(q) {
    const r = await fetch('https://html.duckduckgo.com/html/?kl=us-en&q=' + encodeURIComponent(q), {
        headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9' },
        signal: AbortSignal.timeout(10000)
    });
    const html = await r.text();
    const out = [];
    for (const b of html.split('class="result results_links').slice(1)) {
        const m = b.match(/class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
        if (!m) continue;
        let url = m[1].replace(/&amp;/g, '&');
        const t = url.match(/[?&]uddg=([^&]+)/);
        if (t) url = decodeURIComponent(t[1]);
        if (!/^https?:/.test(url) || /duckduckgo\.com\/y\.js/.test(url)) continue;
        const sn = b.match(/class="result__snippet"[^>]*>([\s\S]*?)<\/a>/);
        out.push({ url, title: text(m[2]), snippet: sn ? text(sn[1]) : '' });
    }
    return out;
}

async function search(q) {
    try {
        const d = await searchDdg(q);
        if (d.length) return d;
    } catch (e) {}
    return searchBing(q);
}

async function searchBing(q) {
    const r = await fetch('https://www.bing.com/search?setlang=en&cc=us&q=' + encodeURIComponent(q), {
        headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9' },
        signal: AbortSignal.timeout(15000)
    });
    const html = await r.text();
    const out = [];
    for (const b of html.match(/<li class="b_algo"[\s\S]*?<\/li>/g) || []) {
        const m = b.match(/<h2[^>]*><a[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
        if (!m) continue;
        const url = realUrl(m[1]);
        if (!/^https?:/.test(url)) continue;
        const p = b.match(/<p[^>]*>([\s\S]*?)<\/p>/);
        out.push({ url, title: text(m[2]), snippet: p ? text(p[1]) : '' });
    }
    return out;
}

async function searchPage(q) {
    let results = [], error = '';
    try { results = await search(q); } catch (e) { error = 'Search failed, try again.'; }
    if (!results.length && !error) error = 'No results.';
    return `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>${esc(q)} - Search</title>
<style>body{font:16px system-ui;max-width:720px;margin:2rem auto;padding:0 1rem;background:#111;color:#eee}input{width:100%;padding:.7rem;font-size:1rem;box-sizing:border-box;border-radius:8px;border:0}.r{margin:1.4rem 0}.r a{color:#8cf;font-size:1.15rem}cite{display:block;color:#7a7;font-size:.8rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.r p{margin:.3rem 0;color:#ccc}</style>
<form action=/search><input name=q value="${esc(q)}"></form>
${error ? '<p>' + error + '</p>' : ''}
${results.map(r => `<div class=r><a href="#" data-u="${esc(r.url)}">${esc(r.title)}</a><cite>${esc(r.url)}</cite><p>${esc(r.snippet)}</p></div>`).join('')}
<script src=/uv/uv.bundle.js></script><script src=/uv/uv.config.js></script>
<script>
navigator.serviceWorker.register('/sw.js',{scope:__uv$config.prefix}).then(function(reg){
  var sw=reg.active||reg.waiting||reg.installing;
  window.swReady=new Promise(function(res){ if(!sw||sw.state==='activated')return res();
    sw.addEventListener('statechange',function(){if(sw.state==='activated')res()}); setTimeout(res,5000)});
});
document.addEventListener('click',function(e){var a=e.target.closest('a[data-u]'); if(!a)return; e.preventDefault();
  (window.swReady||Promise.resolve()).then(function(){location.href=__uv$config.prefix+__uv$config.encodeUrl(a.dataset.u)})});
</script>`;
}

server.on('request', async (request, response) => {
    if (bare.route_request(request, response)) return true;
    const u = new URL(request.url, 'http://x');
    if (u.pathname === '/search') {
        const q = (u.searchParams.get('q') || '').trim();
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        return response.end(await searchPage(q));
    }
    serve.serve(request, response);
});

server.on('upgrade', (req, socket, head) => {
	if(bare.route_upgrade(req, socket, head))return;
	socket.end();
});

server.listen(process.env.PORT || 8080);