function startGallery() {
  let works = [];
  let catalogState = 'loading';
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const image = id => /^\d+$/.test(id) ? 'assets/' + id + '.jpg' : 'api/media/' + id;
  const escapeHtml = text => String(text).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
  const instagram = 'https://www.instagram.com/art.kristas/';
  const direct = 'https://ig.me/m/art.kristas';
  const telegram = $('#contact-telegram').getAttribute('href');
  const viber = $('#contact-viber').getAttribute('href');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem('kristas-' + key)) ?? fallback; }
    catch { return fallback; }
  };
  const save = (key, value) => {
    try { localStorage.setItem('kristas-' + key, JSON.stringify(value)); } catch {}
  };
  let language = read('language', 'en') === 'ru' ? 'ru' : 'en';
  const savedKeys = read('favorites-v2', read('favorites', []).map(index => 'original-' + (index + 1)));
  let favoriteIds = new Set();
  let swipeLearned = read('catalog-swipe-learned', false) === true;
  const t = (en, ru) => language === 'ru' ? ru : en;
  const asset = name => '<img class="ui-icon" src="assets/' + name + '.svg" alt="" aria-hidden="true">';
  const label = (selector, en, ru) => $(selector).setAttribute('aria-label', t(en, ru));
  const dialog = $('#panel');
  let opener;
  let mode = '';
  let artworkReturn;
  const slug = name => name.toLowerCase().replaceAll(' ', '-');
  const workLink = index => new URL('#work-' + (works[index].link ?? slug(works[index].name)), location.href).href;
  const announce = message => { $('#status').textContent = message; };
  const markupButton = (text, action, className = 'button') =>
    '<button class="' + className + '" type="button" data-action="' + action + '">' + text + '</button>';

  let current = 0;
  let paused = reduced.matches;
  let timer;
  let slideRequest = 0;
  const slideImages = new Map();
  function slideControls() {
    label('#prev', 'Previous slide', 'Предыдущий слайд');
    label('#next', 'Next slide', 'Следующий слайд');
    label('#pause', ...(paused ? ['Play slideshow', 'Запустить слайд-шоу'] : ['Pause slideshow', 'Приостановить слайд-шоу']));
    $('#pause').title = $('#pause').getAttribute('aria-label');
    $('#pause').innerHTML = asset(paused ? 'play' : 'pause');
  }
  function schedule() {
    clearTimeout(timer);
    if (works.length > 1 && !paused && !document.hidden) timer = setTimeout(() => changeSlide(1), 7600);
  }
  async function changeSlide(step) {
    if (!works.length) return;
    current = (current + step + works.length) % works.length;
    const requested = current;
    const generation = ++slideRequest;
    schedule();
    const work = works[requested];
    const room = work.rooms[0];
    let next = slideImages.get(requested);
    if (!next) {
      next = new Image();
      next.alt = room ? room[0] + ' — ' + work.name : work.name;
      next.src = image(room?.[3] ?? work.image);
      if (!slideImages.size) next.fetchPriority = 'high';
      slideImages.set(requested, next);
    }
    try { await next.decode(); } catch { return; }
    if (generation !== slideRequest) return;
    const stage = $('#slides');
    const previous = stage.querySelector('.shown');
    if (next !== previous) {
      stage.querySelectorAll('img:not(.shown)').forEach(element => element.remove());
      stage.append(next);
      next.classList.remove('shown');
      next.getBoundingClientRect();
      previous?.classList.remove('shown');
      previous?.setAttribute('aria-hidden', 'true');
      next.removeAttribute('aria-hidden');
      next.classList.add('shown');
    }
    $('#slide-title').textContent = work.name;
    $('#slide-room').textContent = room?.[0] ?? '';
    $('#position').textContent = String(requested + 1).padStart(2, '0') + ' / ' + String(works.length).padStart(2, '0');
  }
  $('#prev').onclick = () => changeSlide(-1);
  $('#next').onclick = () => changeSlide(1);
  $('#pause').onclick = () => { paused = !paused; slideControls(); schedule(); };
  document.addEventListener('visibilitychange', schedule);
  reduced.addEventListener('change', () => { if (reduced.matches) paused = true; slideControls(); schedule(); });

  const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
  let cardViews = [];
  const frameCount = (index, total) => [index + 1, total].map(value => String(value).padStart(2, '0')).join('/');
  function renderCards() {
    cardViews = works.map(work => ({
      frames: [...work.rooms.map(room => ({id: room[3], alt: room[0]})), {id: work.image, alt: work.name}],
      index: 0,
      lastRoom: 0
    }));
    $('#grid').innerHTML = works.map((work, index) => {
      const {frames} = cardViews[index];
      const hasRooms = frames.length > 1;
      return '<article class="card"><div class="card-media" data-card="' + index + '">' +
        '<img class="card-frame ' + (hasRooms ? 'in-room' : 'on-its-own') + '" loading="lazy" src="' + image(frames[0].id) + '" alt="' + escapeHtml(frames[0].alt) + '">' +
        (hasRooms ? '<button class="card-arrow card-prev" type="button" data-step="-1">' + asset('arrow-left') + '</button>' +
          '<button class="card-arrow card-next" type="button" data-step="1">' + asset('arrow-right') + '</button>' : '') +
        '<div class="card-actions">' +
        (hasRooms ? '<button class="icon-button room-button" type="button" data-room="' + index + '" aria-pressed="true">' + asset('armchair') + '</button>' : '') +
        '<button class="icon-button heart" type="button" data-favorite="' + index + '">' + asset('heart') + '</button></div>' +
        '<span class="card-count" aria-live="polite"' + (hasRooms ? '' : ' hidden') + '>' + frameCount(0, frames.length) + '</span></div>' +
        '<div class="card-meta"><div class="label diptych-label"></div><h3><button class="card-title" type="button" data-work="' + index + '">' +
        escapeHtml(work.name) + ' ' + asset('arrow-up-right') + '</button></h3><p class="card-intro"></p></div></article>';
    }).join('');
    all('.card-frame').forEach(img => {
      const showImage = () => img.classList.add('image-ready');
      const decode = () => img.decode().then(showImage, showImage);
      if (img.complete) decode();
      else {
        img.addEventListener('load', decode, {once: true});
        img.addEventListener('error', showImage, {once: true});
      }
    });
  }
  function updateFavorites() {
    all('.heart').forEach(button => {
      const index = Number(button.dataset.favorite);
      const saved = favoriteIds.has(index);
      const name = works[index].name;
      const caption = saved ? t('Remove from favorites', 'Убрать из избранного') : t('Save to favorites', 'Добавить в избранное');
      button.setAttribute('aria-pressed', String(saved));
      button.setAttribute('aria-label', caption + ' · ' + name);
      button.title = caption;
    });
    $('#count').textContent = favoriteIds.size;
    $('#count').hidden = favoriteIds.size === 0;
    label('#favorites', 'Favorites (' + favoriteIds.size + ')', 'Избранное (' + favoriteIds.size + ')');
  }
  function showCardFrame(media, index) {
    const view = cardViews[Number(media.dataset.card)];
    view.index = (index + view.frames.length) % view.frames.length;
    const showInterior = view.index < view.frames.length - 1;
    if (showInterior) view.lastRoom = view.index;
    const frame = view.frames[view.index];
    const img = media.querySelector('.card-frame');
    const src = image(frame.id);
    if (img.getAttribute('src') !== src) img.src = src;
    img.alt = frame.alt;
    img.classList.toggle('in-room', showInterior);
    img.classList.toggle('on-its-own', !showInterior);
    media.querySelector('.card-count').textContent = frameCount(view.index, view.frames.length);
    const button = media.querySelector('.room-button');
    if (!button) return;
    const caption = showInterior
      ? t('Show artwork on its own', 'Показать картину отдельно')
      : t('Show artwork in the room', 'Показать картину в интерьере');
    button.setAttribute('aria-pressed', String(showInterior));
    button.setAttribute('aria-label', caption);
    button.title = caption;
  }
  function toggleFavorite(index) {
    const saved = favoriteIds.has(index);
    if (saved) favoriteIds.delete(index); else favoriteIds.add(index);
    save('favorites-v2', [...favoriteIds].map(index => works[index].key));
    updateFavorites();
    announce((saved ? t('Removed: ', 'Удалено: ') : t('Saved: ', 'Добавлено: ')) + works[index].name);
  }
  function translate() {
    document.documentElement.lang = language;
    all('[data-en]').forEach(element => { element.textContent = element.dataset[language]; });
    all('[data-lang]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.lang === language)));
    all('.card').forEach((card, index) => {
      const work = works[index];
      card.querySelector('.diptych-label').textContent = t('Diptych ', 'Диптих ') + (numerals[index] ?? (index + 1));
      card.querySelector('.card-intro').textContent = t(...work.intro);
      const media = card.querySelector('.card-media');
      showCardFrame(media, cardViews[index].index);
      media.querySelector('.card-prev')?.setAttribute('aria-label', t('Previous image', 'Предыдущее изображение'));
      media.querySelector('.card-next')?.setAttribute('aria-label', t('Next image', 'Следующее изображение'));
    });
    document.title = 'KRISTAS ART — ' + $('#hero-title').textContent;
    $('meta[name=description]').content = t('Original art by Kristina Sulima. Explore the collection and commission a painting.', 'Авторские картины Кристины Сулимы. Коллекция и картины на заказ.');
    updateCatalogFeedback();
    label('#nav', 'Main navigation', 'Основная навигация');
    label('#menu', 'Menu', 'Меню');
    label('#close', 'Close', 'Закрыть');
    updateFavorites();
    slideControls();
  }
  function updateCatalogFeedback() {
    const loading = catalogState === 'loading';
    const failed = catalogState === 'failed';
    const message = loading ? t('Loading the collection…', 'Загружаем коллекцию…')
      : failed ? t('The collection could not be loaded.', 'Не удалось загрузить коллекцию.')
      : works.length ? '' : t('The collection is currently empty.', 'В коллекции пока нет картин.');
    if ($('#catalog-message').textContent !== message) $('#catalog-message').textContent = message;
    $('.catalog-spinner').hidden = !loading;
    $('#catalog-status').hidden = !message;
    $('#catalog-retry').hidden = !failed;
    $('#grid').setAttribute('aria-busy', String(loading));
    $('#catalog-swipe-hint').hidden = swipeLearned || !works.some(work => work.rooms.length);
  }
  all('[data-lang]').forEach(button => { button.onclick = () => { language = button.dataset.lang; save('language', language); translate(); }; });
  all('[data-icon]').forEach(element => { element.innerHTML = asset(element.dataset.icon); });
  translate();
  $('.hero-figure').hidden = !works.length;
  $('.slide-controls').hidden = works.length < 2;
  changeSlide(0);
  function toggleMenu(open) {
    $('#nav').classList.toggle('open', open);
    $('#menu').setAttribute('aria-expanded', String(open));
  }
  $('#menu').onclick = () => toggleMenu(!$('#nav').classList.contains('open'));
  all('#nav a').forEach(a => { a.onclick = () => toggleMenu(false); });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && $('#nav').classList.contains('open')) { toggleMenu(false); $('#menu').focus(); }
  });

  const header = $('.header');
  let lastScrollY = Math.max(0, window.scrollY);
  let scrollTravel = 0;
  window.addEventListener('scroll', () => {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const scrollY = Math.max(0, Math.min(window.scrollY, maxScroll));
    const delta = scrollY - lastScrollY;
    lastScrollY = scrollY;

    if (scrollY <= header.offsetHeight || $('#nav').classList.contains('open') || header.matches(':has(:focus-visible)')) {
      header.classList.remove('header-hidden');
      scrollTravel = 0;
      return;
    }
    if (!delta) return;
    scrollTravel = Math.sign(delta) === Math.sign(scrollTravel) ? scrollTravel + delta : delta;
    if (scrollTravel >= 14) header.classList.add('header-hidden');
    if (scrollTravel <= -8) header.classList.remove('header-hidden');
  }, {passive: true});
  header.addEventListener('focusin', () => {
    if (!header.matches(':has(:focus-visible)')) return;
    header.classList.remove('header-hidden');
    scrollTravel = 0;
  });

  function show(title, content, nextMode) {
    mode = nextMode;
    $('#panel-back').hidden = !artworkReturn;
    $('#panel-title').textContent = title;
    $('#panel-content').innerHTML = content;
    if (!dialog.open) { opener = document.activeElement; dialog.showModal(); }
    dialog.scrollTop = 0;
    $('#close').focus();
    requestAnimationFrame(updatePanelScroll);
  }

  function rememberArtwork(trigger) {
    if (mode !== 'work') return;
    const content = document.createDocumentFragment();
    artworkReturn = {title: $('#panel-title').textContent, scrollTop: dialog.scrollTop, trigger, content};
    content.append(...$('#panel-content').childNodes);
  }

  $('#panel-back').onclick = () => {
    if (!artworkReturn) return;
    const {title, content, scrollTop, trigger} = artworkReturn;
    artworkReturn = null;
    mode = 'work';
    $('#panel-title').textContent = title;
    $('#panel-content').replaceChildren(content);
    $('#panel-back').hidden = true;
    trigger.focus({preventScroll: true});
    dialog.scrollTop = scrollTop;
    updatePanelScroll();
  };

  const scrollIndicator = $('.panel-scroll-indicator');
  const mobilePanel = matchMedia('(max-width: 720px)');
  function updatePanelScroll() {
    const remaining = dialog.scrollHeight - dialog.clientHeight;
    const showIndicator = dialog.open && mobilePanel.matches && (mode === 'work' || mode === 'image') && remaining > 2;
    scrollIndicator.hidden = !showIndicator;
    if (!showIndicator) return;
    const track = dialog.clientHeight - 36;
    const length = Math.max(24, track * dialog.clientHeight / dialog.scrollHeight);
    const thumb = scrollIndicator.firstElementChild;
    thumb.style.height = length + 'px';
    const progress = Math.max(0, Math.min(1, dialog.scrollTop / remaining));
    thumb.style.transform = 'translateY(' + progress * (track - length) + 'px)';
  }
  dialog.addEventListener('scroll', updatePanelScroll, {passive: true});
  const panelObserver = new ResizeObserver(updatePanelScroll);
  panelObserver.observe(dialog);
  panelObserver.observe($('#panel-content'));
  mobilePanel.addEventListener('change', updatePanelScroll);
  function renderFavorites() {
    const items = [...favoriteIds].map(index =>
      '<div class="favorite-row"><button type="button" class="card-title" data-work="' + index + '">' + escapeHtml(works[index].name) + '</button>' +
      '<button type="button" class="icon-button" data-remove="' + index + '" aria-label="' + t('Remove', 'Убрать') + ' · ' + escapeHtml(works[index].name) + '">' + asset('x') + '</button></div>').join('');
    show(t('Favorites', 'Избранное'), items
      ? items + '<div class="panel-actions">' + markupButton(t('Ask about these works', 'Спросить об этих работах'), 'ask-favorites', 'button dark') + '</div>'
      : '<p>' + t('Save a diptych using the heart in the collection.', 'Нажмите на сердце рядом с работой, чтобы сохранить её.') + '</p>', 'favorites');
  }
  function openWork(index) {
    artworkReturn = null;
    const work = works[index];
    const rooms = work.rooms.map(([name, en, ru, id]) =>
      '<figure><button class="panel-art" type="button" data-view="' + id + '" aria-label="' +
      t('Enlarge ', 'Увеличить ') + escapeHtml(name) + '"><img src="' + image(id) + '" alt="' + escapeHtml(name) + '" loading="lazy"></button>' +
      '<figcaption><strong>' + escapeHtml(name) + '</strong>' + escapeHtml(t(en, ru)) + '</figcaption></figure>').join('');
    show(work.name, '<div class="panel-description"><button class="panel-art" type="button" data-view="' + work.image +
      '" aria-label="' + t('Enlarge artwork', 'Увеличить работу') + '"><img src="' + image(work.image) + '" alt="' + escapeHtml(work.name) + '"></button><div><p>' + escapeHtml(t(...work.intro)) +
      '</p><p>' + escapeHtml(t(...work.description)) + '</p><div class="panel-actions">' +
      markupButton(t('Ask about the original', 'Спросить об оригинале'), 'original-' + index, 'button dark') +
      markupButton(t('Commission in this style', 'Заказать в этом стиле'), 'commission-' + index) +
      markupButton(t('Copy link', 'Копировать ссылку'), 'link-' + index) +
      '</div></div></div>' + (rooms ? '<div class="room-grid">' + rooms + '</div><p class="fine-print">' +
      t('Room visualizations are illustrative.', 'Интерьеры показаны для иллюстрации.') + '</p>' : ''), 'work');
  }
  function contact(kind, indices = []) {
    const names = indices.map(index => works[index].name).join(', ');
    let message = '';
    if (kind === 'original') message = t('Hi Kristina! I’m interested in the original diptych ' + names + '. Is it available?', 'Кристина, здравствуйте! Меня интересует оригинал диптиха ' + names + '. Он доступен?');
    if (kind === 'commission') message = names
      ? t('Hi Kristina! I’d like to commission a painting inspired by ' + names + '.', 'Кристина, здравствуйте! Хочу заказать картину в стилистике ' + names + '.')
      : t('Hi Kristina! I’d like to discuss commissioning an original diptych for my space.', 'Кристина, здравствуйте! Хочу обсудить заказ авторского диптиха для моего интерьера.');
    if (kind === 'favorites') message = t('Hi Kristina! I’ve saved these diptychs and would like to know more: ' + names + '.', 'Кристина, здравствуйте! Я сохранил(а) эти диптихи и хочу узнать о них подробнее: ' + names + '.');
    show(t('Contact Kristina', 'Связаться с Кристиной'),
      (message ? '<p>' + t('Copy your message and paste it into the chat you choose.', 'Скопируйте сообщение и вставьте его в выбранный чат.') +
        '</p><p class="message">' + escapeHtml(message) + '</p>' : '') + '<div class="panel-actions">' +
      (message ? markupButton(t('Copy message', 'Копировать сообщение'), 'copy-message') : '') +
      '<a class="button dark" href="' + direct + '" target="_blank" rel="noopener">Instagram Direct ' + asset('arrow-up-right') + '</a>' +
      '<a class="button" href="' + telegram + '" target="_blank" rel="noopener">Telegram ' + asset('arrow-up-right') + '</a>' +
      '<a class="button" href="' + viber + '">Viber ' + asset('arrow-up-right') + '</a>' +
      '<a class="button" href="' + instagram + '" target="_blank" rel="noopener">@art.kristas</a></div>', 'contact');
  }
  async function copy(text, button) {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const field = document.createElement('textarea');
      field.value = text;
      field.setAttribute('aria-label', t('Copy this text', 'Скопируйте этот текст'));
      $('#panel-content').append(field);
      field.focus();
      field.select();
      if (!document.execCommand('copy')) return;
      field.remove();
      button.focus();
    }
    button.textContent = t('Copied', 'Скопировано');
    announce(button.textContent);
  }
  $('#favorites').onclick = renderFavorites;
  $('#commission-button').onclick = () => contact('commission');
  $('#contact-button').onclick = () => contact('contact');
  $('#close').onclick = () => dialog.close();
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    mode = '';
    artworkReturn = null;
    if (location.hash.startsWith('#work-')) history.replaceState(null, '', '#collection');
    opener?.focus({preventScroll:true});
  });
  const settleCard = new WeakMap();
  $('#grid').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.work !== undefined) openWork(Number(button.dataset.work));
    if (button.dataset.favorite !== undefined) toggleFavorite(Number(button.dataset.favorite));
    const media = button.closest('.card-media');
    if (!media) return;
    if (button.dataset.room !== undefined || button.dataset.step !== undefined) settleCard.get(media)?.();
    const view = cardViews[Number(media.dataset.card)];
    if (button.dataset.room !== undefined) showCardFrame(media, view.index === view.frames.length - 1 ? view.lastRoom : view.frames.length - 1);
    if (button.dataset.step !== undefined) showCardFrame(media, view.index + Number(button.dataset.step));
  });

  let activeCard;
  function activateCard(media) {
    activeCard?.classList.remove('card-active');
    activeCard = media;
    activeCard?.classList.add('card-active');
  }
  function enableSwipe(surface, move, activate = () => {}) {
    let start;
    surface.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') return;
      activate();
      if (!event.isPrimary || event.target.closest('button')) return;
      start = {id: event.pointerId, x: event.clientX, y: event.clientY};
    });
    surface.addEventListener('pointerup', event => {
      if (start?.id !== event.pointerId) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      start = null;
      if (Math.abs(dx) >= 38 && Math.abs(dx) > Math.abs(dy) * 1.25) move(dx < 0 ? 1 : -1);
    });
    surface.addEventListener('pointercancel', () => { start = null; });
  }
  function enableCardDrag(media, view) {
    const frame = media.querySelector('.card-frame');
    let gesture;
    let animation;
    let neighbor;
    let direction;

    function clear() {
      animation?.cancel();
      animation = null;
      neighbor?.remove();
      neighbor = null;
      frame.style.transform = '';
    }

    function position(offset, width) {
      const step = offset <= 0 ? 1 : -1;
      if (!neighbor || direction !== step) {
        neighbor?.remove();
        direction = step;
        const index = (view.index + step + view.frames.length) % view.frames.length;
        neighbor = new Image();
        neighbor.className = 'card-drag-preview ' + (index < view.frames.length - 1 ? 'in-room' : 'on-its-own');
        neighbor.alt = '';
        neighbor.setAttribute('aria-hidden', 'true');
        neighbor.src = image(view.frames[index].id);
        frame.after(neighbor);
      }
      frame.style.transform = 'translateX(' + offset + 'px)';
      neighbor.style.transform = 'translateX(' + (offset + direction * width) + 'px)';
    }

    function finish(event, cancelled = false) {
      if (gesture?.id !== event.pointerId) return;
      const drag = gesture;
      gesture = null;
      if (!drag.horizontal) return;
      const velocity = performance.now() - drag.sampleTime < 85 ? drag.velocity : 0;
      const projected = drag.offset + velocity * 105;
      const step = !cancelled && Math.abs(projected) >= Math.min(64, drag.width * .19) &&
        Math.sign(projected) === Math.sign(drag.offset) ? direction : 0;
      const destination = -step * drag.width;
      function commit() {
        clear();
        if (step) {
          showCardFrame(media, view.index + step);
          if (!swipeLearned) {
            swipeLearned = true;
            save('catalog-swipe-learned', true);
            $('#catalog-swipe-hint').hidden = true;
          }
        }
      }
      if (reduced.matches || !neighbor || destination === drag.offset) {
        commit();
        return;
      }
      const timing = {duration: Math.min(260, 140 + Math.abs(destination - drag.offset) * .28), easing: 'cubic-bezier(.2,.72,.24,1)', fill: 'forwards'};
      animation = frame.animate({transform: [frame.style.transform, 'translateX(' + destination + 'px)']}, timing);
      const incoming = neighbor.animate({transform: [neighbor.style.transform, 'translateX(' + (destination + direction * drag.width) + 'px)']}, timing);
      const outgoing = animation;
      outgoing.onfinish = () => {
        incoming.cancel();
        commit();
      };
      outgoing.oncancel = () => incoming.cancel();
    }

    settleCard.set(media, () => { if (!gesture) clear(); });
    media.addEventListener('pointerdown', event => {
      if (event.pointerType === 'mouse') return;
      activateCard(media);
      if (!event.isPrimary || event.target.closest('button')) return;
      const width = media.clientWidth;
      let offset = 0;
      if (animation) {
        offset = new DOMMatrixReadOnly(getComputedStyle(frame).transform).m41;
        clear();
        position(offset, width);
      }
      gesture = {id: event.pointerId, x: event.clientX, y: event.clientY, width, offset, origin: offset,
        horizontal: offset !== 0, sampleX: event.clientX, sampleTime: performance.now(), velocity: 0};
    });
    media.addEventListener('pointermove', event => {
      if (gesture?.id !== event.pointerId) return;
      const dx = event.clientX - gesture.x;
      if (!gesture.horizontal) {
        const dy = event.clientY - gesture.y;
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) {
          gesture = null;
          return;
        }
        if (Math.abs(dx) < 10 || Math.abs(dx) <= Math.abs(dy)) return;
        gesture.horizontal = true;
        media.setPointerCapture(event.pointerId);
      }
      const now = performance.now();
      gesture.velocity = Math.max(-2.5, Math.min(2.5, (event.clientX - gesture.sampleX) / Math.max(12, now - gesture.sampleTime)));
      gesture.sampleX = event.clientX;
      gesture.sampleTime = now;
      gesture.offset = Math.max(-gesture.width, Math.min(gesture.width, gesture.origin + dx));
      if (!reduced.matches) position(gesture.offset, gesture.width);
      else direction = gesture.offset < 0 ? 1 : -1;
    });
    media.addEventListener('pointerup', event => finish(event));
    media.addEventListener('pointercancel', event => finish(event, true));
    media.addEventListener('lostpointercapture', event => {
      if (event.target === media) finish(event, true);
    });
  }
  function bindCardGestures() {
    all('.card-media').forEach(media => {
      media.addEventListener('pointerenter', event => {
        if (event.pointerType === 'mouse') activateCard(media);
      });
      media.addEventListener('pointerleave', event => {
        if (event.pointerType === 'mouse' && activeCard === media) activateCard(null);
      });
      const view = cardViews[Number(media.dataset.card)];
      if (view.frames.length > 1) enableCardDrag(media, view);
      else media.addEventListener('pointerdown', () => activateCard(media));
    });
  }
  enableSwipe($('#slides'), changeSlide);
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.card-media')) activateCard(null);
  });
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { work, remove, view, action } = button.dataset;
    if (work !== undefined) openWork(Number(work));
    if (remove !== undefined) { toggleFavorite(Number(remove)); renderFavorites(); }
    if (view !== undefined) {
      const caption = button.querySelector('img').alt;
      rememberArtwork(button);
      show(caption, '<div class="image-view"><img src="' + image(view) + '" alt="' + escapeHtml(caption) + '"></div><div class="panel-actions">' +
        markupButton(t('Zoom', 'Приблизить'), 'zoom') + '</div>', 'image');
    }
    if (!action) return;
    const [type, value] = action.split('-');
    if (type === 'commission' || type === 'original') {
      rememberArtwork(button);
      contact(type, [Number(value)]);
    }
    if (type === 'link') copy(workLink(Number(value)), button);
    if (action === 'ask-favorites') contact('favorites', [...favoriteIds]);
    if (action === 'copy-message' && mode === 'contact') copy($('.message').textContent, button);
    if (action === 'zoom') {
      const active = $('.image-view').classList.toggle('zoom');
      button.textContent = active ? t('Reset zoom', 'Вернуть масштаб') : t('Zoom', 'Приблизить');
    }
  });
  function readWorkLink() {
    const index = works.findIndex(work => location.hash === '#work-' + (work.link ?? slug(work.name)));
    if (index >= 0) openWork(index);
  }
  window.addEventListener('hashchange', readWorkLink);
  if (!reduced.matches && 'IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver(entries => {
      entries.filter(entry => entry.isIntersecting).forEach(entry => {
        entry.target.classList.add('reveal');
          revealObserver.unobserve(entry.target);
      });
    }, {threshold:.12});
    all('.diptych, .commission-inner, .artist').forEach(element => revealObserver.observe(element));
  }
  if ('IntersectionObserver' in window) {
    const heroVisibility = new IntersectionObserver(([entry]) => {
      document.body.classList.toggle('hero-visible', entry.isIntersecting);
    });
    heroVisibility.observe($('.hero'));
  }
  async function refreshCatalog(retry = false) {
    catalogState = 'loading';
    updateCatalogFeedback();
    const status = $('#catalog-status');
    if (retry) status.focus({preventScroll: true});
    try { works = await fetchGallery(); }
    catch {
      catalogState = 'failed';
      updateCatalogFeedback();
      if (retry && document.activeElement === status) $('#catalog-retry').focus({preventScroll: true});
      return;
    }
    const moveFocus = retry && document.activeElement === status;
    catalogState = 'ready';
    favoriteIds = new Set(works.flatMap((work, index) => savedKeys.includes(work.key) ? [index] : []));
    renderCards();
    bindCardGestures();
    translate();
    $('.hero-figure').hidden = !works.length;
    $('.slide-controls').hidden = works.length < 2;
    changeSlide(0);
    readWorkLink();
    if (moveFocus && !dialog.open) $('#collection-title').focus();
  }
  $('#catalog-retry').onclick = () => refreshCatalog(true);
  refreshCatalog();
}

async function fetchGallery() {
  const originals = works.map((work, i) => ({...work, key: 'original-' + (i + 1)}));
  if (location.protocol === 'file:') return originals;
  const response = await fetch('api/catalog', {cache: 'no-store', signal: AbortSignal.timeout(6000)});
  if (!response.ok) throw new Error('Catalog unavailable');
  const data = await response.json();
  const hidden = new Set(data.hidden);
  const added = data.works.map(work => {
    const roomName = work.name;
    const intro = [work.description_en || work.description_ru, work.description_ru || work.description_en];
    return {
      key: work.id, link: work.id, name: work.name, intro, description: ['', ''],
      image: work.id + '/art',
      rooms: work.has_room ? [[roomName, '', '', work.id + '/room']] : []
    };
  });
  return [...originals.filter(work => !hidden.has(work.key)), ...added];
}

async function loadBookletLink() {
  const links = document.querySelectorAll('.booklet-desktop, .booklet-mobile');
  if (location.protocol !== 'file:') {
    try {
      const response = await fetch('api/booklet/status', {cache: 'no-store', signal: AbortSignal.timeout(6000)});
      if (!response.ok || !(await response.json()).available) return;
      links.forEach(link => { link.href = 'api/booklet'; });
    } catch { return; }
  }
  links.forEach(link => { link.hidden = false; });
}
loadBookletLink();
startGallery();

