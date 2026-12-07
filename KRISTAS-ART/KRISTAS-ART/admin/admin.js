const $ = selector => document.querySelector(selector);
const login = $('#login');
const add = $('#add');
const confirmation = $('#delete-dialog');
const endpoint = new URL('../api/admin/catalog', location.href);
const bookletEndpoint = new URL('../api/admin/booklet', location.href);
const bookletForm = $('#booklet-form');
const bookletConfirm = $('#booklet-confirm');
const original = works.map((work, i) => ({...work, id: 'original-' + (i + 1)}));
let token = '';
let selected = null;
let addId = '';
let busy = false;

function feedback(text) { $('#feedback').textContent = text; }
async function request(method, {id, body, endpointUrl = endpoint, headers = {}} = {}) {
  const url = id ? new URL(endpointUrl.href + '/' + encodeURIComponent(id)) : endpointUrl;
  const response = await fetch(url, {method, body, headers: {...headers, Authorization: 'Bearer ' + token}, cache: 'no-store'});
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error || 'Сервис управления недоступен. Проверьте публикацию.');
  }
  return data;
}
function renderBooklet({state, name, configured}) {
  const available = state !== 'missing';
  $('#booklet-open').hidden = !available;
  $('#booklet-remove').hidden = !configured || !available;
  bookletForm.hidden = !configured;
  $('#booklet-submit').textContent = available ? 'Заменить PDF' : 'Загрузить PDF';
  $('#booklet-status').textContent = configured
    ? (available ? 'На сайте открыт файл ' + name : 'Буклет удалён с сайта.')
    : 'Для загрузки и удаления подключите хранилище BOOKLET_FILES в Cloudflare.';
}

async function getBooklet() {
  try { renderBooklet(await request('GET', {endpointUrl: bookletEndpoint})); }
  catch (error) {
    bookletForm.hidden = true;
    $('#booklet-open').hidden = true;
    $('#booklet-remove').hidden = true;
    $('#booklet-status').textContent = error.message;
  }
}

function render(catalog) {
  const hidden = new Set(catalog.hidden);
  const items = [...original.filter(work => !hidden.has(work.id)), ...catalog.works];
  $('#works').replaceChildren();
  if (!items.length) {
    const item = document.createElement('li');
    item.textContent = 'Галерея пока пуста.';
    $('#works').append(item);
  }
  for (const work of items) {
    const item = document.createElement('li');
    const image = new Image();
    image.alt = '';
    image.loading = 'lazy';
    image.src = work.image ? '../assets/' + work.image + '.jpg' : '../api/media/' + work.id + '/art';
    const name = document.createElement('span');
    name.textContent = work.name;
    const button = document.createElement('button');
    button.className = 'button';
    button.type = 'button';
    button.textContent = 'Удалить';
    button.setAttribute('aria-label', 'Удалить ' + work.name);
    button.onclick = () => {
      selected = work.id;
      $('#delete-name').textContent = work.name;
      confirmation.returnValue = 'cancel';
      confirmation.showModal();
    };
    item.append(image, name, button);
    $('#works').append(item);
  }
}
async function run(operation) {
  if (busy) return;
  busy = true;
  feedback('');
  const buttons = [...document.querySelectorAll('button:not(:disabled)')];
  buttons.forEach(button => { button.disabled = true; });
  try { await operation(); }
  catch (error) { feedback(error.message); }
  finally {
    buttons.forEach(button => { button.disabled = false; });
    busy = false;
  }
}
login.onsubmit = event => {
  event.preventDefault();
  run(async () => {
    token = login.elements.key.value.trim();
    try { render(await request('GET')); }
    catch (error) { token = ''; throw error; }
    login.reset();
    login.hidden = true;
    $('#workspace').hidden = false;
    add.elements.name.focus();
    await getBooklet();
  });
};
add.oninput = () => { addId = ''; };
add.onsubmit = event => {
  event.preventDefault();
  run(async () => {
    const form = new FormData(add);
    addId ||= crypto.randomUUID();
    form.set('id', addId);
    await request('POST', {body: form});
    add.reset();
    addId = '';
    try { render(await request('GET')); feedback('Картина добавлена в галерею.'); }
    catch { feedback('Картина добавлена. Обновите страницу, чтобы увидеть новый список.'); }
  });
};
confirmation.addEventListener('close', () => {
  if (confirmation.returnValue !== 'remove') return;
  run(async () => {
    await request('DELETE', {id: selected});
    try { render(await request('GET')); feedback('Картина удалена из галереи.'); }
    catch { feedback('Картина удалена. Обновите страницу, чтобы увидеть новый список.'); }
  });
});
bookletForm.onsubmit = event => {
  event.preventDefault();
  run(async () => {
    const file = bookletForm.elements.pdf.files[0];
    if (!file || file.size > 32 * 1024 * 1024) throw new Error('Выберите PDF размером до 32 МиБ.');
    renderBooklet(await request('PUT', {
      endpointUrl: bookletEndpoint, body: file,
      headers: {'Content-Type': 'application/pdf', 'X-Booklet-Name': encodeURIComponent(file.name.slice(0, 160).toWellFormed())}
    }));
    bookletForm.reset();
    feedback('Буклет опубликован.');
  });
};
$('#booklet-remove').onclick = () => {
  bookletConfirm.returnValue = 'cancel';
  bookletConfirm.showModal();
};
bookletConfirm.addEventListener('close', () => {
  if (bookletConfirm.returnValue !== 'remove') return;
  run(async () => {
    renderBooklet(await request('DELETE', {endpointUrl: bookletEndpoint}));
    feedback('Буклет удалён.');
  });
});
$('#logout').onclick = () => {
  token = '';
  selected = null;
  addId = '';
  add.reset();
  bookletForm.reset();
  $('#works').replaceChildren();
  $('#workspace').hidden = true;
  login.hidden = false;
  feedback('');
  login.elements.key.focus();
};
