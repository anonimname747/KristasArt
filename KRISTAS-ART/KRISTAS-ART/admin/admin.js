const $ = selector => document.querySelector(selector);
const login = $('#login');
const add = $('#add');
const confirmation = $('#delete-dialog');
const endpoint = new URL('../api/admin/catalog', location.href);
const original = works.map((work, i) => ({...work, id: 'original-' + (i + 1)}));
let token = '';
let selected = null;
let addId = '';
let busy = false;

function feedback(text) { $('#feedback').textContent = text; }
async function request(method, {id, body} = {}) {
  const url = id ? new URL(endpoint.href + '/' + encodeURIComponent(id)) : endpoint;
  const response = await fetch(url, {method, body, headers: {Authorization: 'Bearer ' + token}, cache: 'no-store'});
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error || 'Сервис управления недоступен. Проверьте публикацию.');
  }
  return data;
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
$('#logout').onclick = () => {
  token = '';
  selected = null;
  addId = '';
  add.reset();
  $('#works').replaceChildren();
  $('#workspace').hidden = true;
  login.hidden = false;
  feedback('');
  login.elements.key.focus();
};
