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

// „Sulieti sritį“: ant nuotraukos pele ar pirštu nupiešiami stačiakampiai (pvz., automobilio numeris),
// „Sulieti“ – siunčiama serveriui (dalimis 0–1), jis nuotrauką sulieja ir išsaugo iš naujo.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-blur]');
  if (!b) return;
  e.preventDefault();
  const csrf = b.closest('form')?.querySelector('[name="_csrf"]')?.value ?? document.querySelector('[name="_csrf"]')?.value;
  const dlg = document.createElement('dialog');
  dlg.className = 'blur';
  dlg.innerHTML = `<p class="blur__help">Nupieškite stačiakampį ant numerio (ar kitos vietos), kurią reikia sulieti. Galima kelis.</p>
    <div class="blur__stage"><img alt="Nuotrauka suliejimui"></div>
    <form method="post" class="blur__bar">
      <input type="hidden" name="_csrf"><input type="hidden" name="sritys">
      <button class="btn btn--small" type="submit" disabled>Sulieti</button>
      <button class="btn btn--ghost btn--small" type="button" data-undo disabled>Atšaukti paskutinį</button>
      <button class="btn btn--ghost btn--small" type="button" data-close>Uždaryti</button>
    </form>`;
  const img = dlg.querySelector('img'), stage = dlg.querySelector('.blur__stage'), form = dlg.querySelector('form');
  const [send, undo] = [form.querySelector('[type="submit"]'), form.querySelector('[data-undo]')];
  img.src = b.dataset.src;
  form.action = b.dataset.blur;
  form._csrf.value = csrf ?? '';
  const areas = [];
  const sync = () => {
    form.sritys.value = JSON.stringify(areas.map((a) => a.area));
    send.disabled = undo.disabled = !areas.length;
  };
  const pos = (ev) => {
    const r = img.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height)) };
  };
  let start = null, box = null;
  stage.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    stage.setPointerCapture(ev.pointerId);
    start = pos(ev);
    box = document.createElement('span');
    box.className = 'blur__box';
    stage.append(box);
  });
  stage.addEventListener('pointermove', (ev) => {
    if (!start) return;
    const p = pos(ev);
    const a = { x: Math.min(start.x, p.x), y: Math.min(start.y, p.y), w: Math.abs(p.x - start.x), h: Math.abs(p.y - start.y) };
    Object.assign(box.style, { left: `${a.x * 100}%`, top: `${a.y * 100}%`, width: `${a.w * 100}%`, height: `${a.h * 100}%` });
    box.area = a;
  });
  const end = () => {
    if (!start) return;
    start = null;
    if (box.area && box.area.w > 0.01 && box.area.h > 0.01) areas.push({ area: box.area, box });
    else box.remove();
    sync();
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  undo.addEventListener('click', () => { areas.pop()?.box.remove(); sync(); });
  form.querySelector('[data-close]').addEventListener('click', () => dlg.close());
  form.addEventListener('submit', () => { send.disabled = true; send.textContent = 'Suliejama…'; });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
});

// Meniu telefone: „Meniu“ atveria ir uždaro sąrašą
document.addEventListener('click', (e) => {
  const b = e.target.closest('.bar__menu');
  if (!b) return;
  const open = b.closest('.bar').classList.toggle('bar--open');
  b.setAttribute('aria-expanded', String(open));
});
