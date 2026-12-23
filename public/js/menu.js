// public/js/menu.js — the "Appearance" window of desktop.php: the matrix rain. The other switches: theme.js (colours, see-through, lines) and retro1999.js.
document.addEventListener("DOMContentLoaded", () => {
    const matrixToggle = document.getElementById('matrix-toggle');
    if (matrixToggle) {
        matrixToggle.checked = window.isMatrixEnabled();
        matrixToggle.addEventListener('change', () => window.setMatrixEnabled(matrixToggle.checked));
        window.addEventListener('vb-matrix-change', (e) => { matrixToggle.checked = e.detail.on; });
    }
    document.getElementById('matrix-speed-slider')?.addEventListener('input', (e) => window.updateMatrixSpeed(80 - parseInt(e.target.value, 10)));
});
