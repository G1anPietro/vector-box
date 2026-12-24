// js/traguardi.js — the small notice of a new achievement. A game page calls it when a match ends, with one line:
//   import('/js/traguardi.js').then((m) => m.check()).catch(() => {});
// The server decides (api/profilo.php); a guest gets a 401 and sees nothing. Needs csrf.js in the page.
export async function check() {
    const r = await fetch('/api/profilo.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'check' }) });
    const j = r.ok ? await r.json() : null;
    if (!j || !j.new || !j.new.length) return;
    const it = document.documentElement.lang === 'it';
    const box = document.createElement('div');
    box.setAttribute('role', 'status');
    // system colours: the games have their own look and their own variables
    box.style.cssText = 'position:fixed;z-index:1000;top:calc(12px + env(safe-area-inset-top, 0px));left:50%;transform:translateX(-50%);max-width:calc(100vw - 24px);width:max-content;'
        + 'background:Canvas;color:CanvasText;border:2px solid currentColor;border-radius:12px;font:16px/1.4 system-ui,sans-serif';
    const a = document.createElement('a');
    a.href = '/pages/profilo.php#traguardi';
    a.target = '_blank';   // a match may still be open behind it
    a.style.cssText = 'display:block;padding:12px 16px;color:inherit';
    a.textContent = j.new.length === 1 ? (it ? 'Nuovo traguardo: ' : 'New achievement: ') + j.new[0].name[it ? 'it' : 'en']
        : (it ? 'Nuovi traguardi: ' : 'New achievements: ') + j.new.length;
    document.body.append(box);
    box.append(a);   // after the box is in the page, so a screen reader says it
    setTimeout(() => box.remove(), 8000);
}
