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

// Pasirinktų nuotraukų miniatiūros prieš įkeliant
document.addEventListener('change', (e) => {
  const input = e.target.closest('input[type="file"][data-preview]');
  if (!input) return;
  const list = document.querySelector(input.dataset.preview);
  for (const img of list.querySelectorAll('img')) URL.revokeObjectURL(img.src);
  list.replaceChildren(...[...input.files].map((f) => {
    const li = document.createElement('li');
    const img = document.createElement('img');
    img.src = URL.createObjectURL(f);
    img.alt = f.name;
    const name = document.createElement('span');
    name.textContent = f.name;
    li.append(img, name);
    return li;
  }));
  list.hidden = !input.files.length;
});
