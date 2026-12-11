// Patvirtinimas prieš trynimą ir „Apdorojama…“ siunčiant nuotraukas.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-confirm]');
  if (b && !confirm(b.dataset.confirm)) e.preventDefault();
});
document.addEventListener('submit', (e) => {
  const f = e.target;
  if (!f.dataset.busy) return;
  const btn = f.querySelector('button[type="submit"]');
  if (!btn) return;
  btn.disabled = true;
  btn.textContent = 'Apdorojama…';
  const note = document.createElement('p');
  note.className = 'small';
  note.setAttribute('role', 'status');
  note.textContent = f.dataset.busy;
  btn.after(note);
});
