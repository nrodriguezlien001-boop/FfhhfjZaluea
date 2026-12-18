const form = document.querySelector('form');
const input = form.querySelector('input');

form.addEventListener('submit', async event => {
    event.preventDefault();
    let query = input.value.trim();
    if (!query) return;
    // Plain searches don't need the service worker, so never block on it.
    if (!isUrl(query)) { window.location.href = '/search?q=' + encodeURIComponent(query); return; }
    window.navigator.serviceWorker.register('./sw.js', {
        scope: __uv$config.prefix
    }).then(reg => waitForActive(reg)).catch(() => {}).then(() => {
        let url = query;
        if (!(url.startsWith('https://') || url.startsWith('http://'))) url = 'http://' + url;


        window.location.href = __uv$config.prefix + __uv$config.encodeUrl(url);
    });
});

function isUrl(val = ''){
    if (/^http(s?):\/\//.test(val) || val.includes('.') && val.substr(0, 1) !== ' ') return true;
    return false;
};

function quickLink(url1) {
    window.location.href = __uv$config.prefix + url1;
}

// Navigating before the service worker is active returns an empty (white) page.
function waitForActive(reg) {
    const sw = reg.active || reg.waiting || reg.installing;
    if (!sw || sw.state === 'activated') return Promise.resolve();
    return new Promise(resolve => {
        sw.addEventListener('statechange', () => {
            if (sw.state === 'activated') resolve();
        });
        setTimeout(resolve, 5000);
    });
}
