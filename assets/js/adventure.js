const $ = s => document.querySelector(s),
    main = $('main'),
    types = ['Главный конфликт', 'Арка', 'Ситуация', 'Сцена'],
    colors = ['gold', '#bc9cff', '#79caff', '#64ead2'],
    statuses = ['Набросок', 'В подготовке', 'Готов', 'Активен', 'Завершён', 'Отброшен'],
    scenes = ['Конфликт', 'Исследование', 'Откровение', 'Рефлексия', 'Ход антагониста'],
    outcomes = ['Успех', 'Успех с потерей', 'Компромисс', 'Провал', 'Другой'],
    modes = ['Редактор', 'Дерево', 'Конспект', 'Проверка'];
const groups = [
    ['Рамка',  'Локация / контекст', 'Крючок в героя'],
    ['Конфликт','Носители', 'Проблема', 'Цель партии', 'Цель противника', 'Методы', 'Слабость', 'Противодействие', 'Ставка'],
    ['Развязка', 'Финальная точка'],
    ['Последствия', 'Сдвиг родителя', 'Вторичные изменения', 'Часы', 'Новые следы'],
    ['Результат игры', 'Фактический исход', 'Что произошло', 'Фактическая цена', 'Изменение у родителя', 'Заметки']
];
const uid = () => crypto.getRandomValues(new Uint32Array(4)).join('-'),
    esc = x => String(x ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;'),
    btn = (a, t, id = '', cl = '') => `<button type="button" class="${cl}" data-a="${a}" data-id="${esc(id)}">${esc(t)}</button>`,
    opts = (arr, v) => arr.map(x => `<option ${x===v?'selected':''}>${esc(x)}</option>`).join(''),
    select = (a, arr, v) => `<select data-act="${a}">${opts(arr,v)}</select>`;
let db, projects = [],
    p, n, mode = 0,
    fold = new Set(),
    historyList = [],
    query = '',
    zoom = 1,
    depth = 3,
    full = false,
    filter = 'Все',
    branch = false,
    timer, last = '',
    openGroups = new Set([0, 1, 2, 3]),
    readOnly = false;

function node(d, title = '') {
    return {
        id: uid(),
        d,
        title,
        status: statuses[0],
        scene: scenes[0],
        rest: false,
        f: {},
        paths: [],
        results: [],
        kids: []
    }
}

function demo() {
    let r = node(0, 'Погасший маяк'),
        a = node(1, 'Порт'),
        s = node(2, 'Таможня'),
        c = node(3, 'Допрос');
    r.f = {
        'Проблема': 'Маяк погас. Корабли разбиваются на рифах.',
        'Ставка': 'К рассвету придёт караван.',
        'Финальная точка': 'Судьба морского пути решена.'
    };
    a.f['Проблема'] = 'Выход из порта запрещён.';
    s.f['Финальная точка'] = 'Решено, сможет ли партия выйти в море.';
    s.paths = ['Убедить начальника', 'Найти тайный причал'];
    s.results = [{
        kind: outcomes[1],
        text: 'Выход разрешён',
        price: 'Пришлось назвать заказчика'
    }];
    c.f['Проблема'] = 'Стражник требует назвать заказчика.';
    s.kids = [c, node(3, 'Осмотр причала')];
    a.kids = [s, node(2, 'Контрабандисты')];
    r.kids = [a, node(1, 'Остров'), node(1, 'Хранитель')];
    return r
}
const walk = x => [x, ...x.kids.flatMap(walk)],
    all = () => walk(p.root),
    find = id => all().find(x => x.id === id),
    parent = x => all().find(y => y.kids.includes(x)),
    name = x => x.title.trim() || types[x.d] + ' без названия',
    path = x => x ? [...path(parent(x)), x] : [],
    clone = x => JSON.parse(JSON.stringify(x));

function save() {
    clearTimeout(timer);
    if (!db || readOnly) {
        $('#save').textContent = 'Нет локального сохранения — скачайте JSON';
        return
    }
    try {
        let tx = db.transaction('books', 'readwrite');
        tx.objectStore('books').put(p);
        $('#save').textContent = 'Сохранение…';
        tx.oncomplete = () => $('#save').textContent = '✓ В этом браузере · ' + new Date().toLocaleTimeString();
        tx.onabort = () => $('#save').textContent = 'Ошибка записи! Скачайте JSON'
    } catch {
        $('#save').textContent = 'Ошибка записи! Скачайте JSON'
    }
}

function snapshot(key = '') {
    if (!key || key !== last) {
        historyList.push([clone(p.root), n.id]);
        if (historyList.length > 25) historyList.shift()
    }
    last = key
}

function use(book) {
    if (p) save();
    p = book;
    n = p.root;
    historyList = [];
    last = '';
    fold.clear();
    mode = 0;
    query = '';
    branch = false;
    filter = 'Все';
    render()
}

function create(root) {
    const book = {
        version: 1,
        id: uid(),
        root
    };
    projects.push(book);
    use(book);
    save()
}

function init() {
    if (projects.length) use(projects[0]);
    else create(demo())
}
try {
    let req = indexedDB.open('fractal-adventures-v1', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('books', {
        keyPath: 'id'
    });
    req.onerror = init;
    req.onsuccess = () => {
        db = req.result;
        let q = db.transaction('books').objectStore('books').getAll();
        q.onsuccess = () => {
            projects = q.result;
            init()
        };
        q.onerror = () => {
            readOnly = true;
            init()
        }
    }
} catch {
    init()
}
window.addEventListener('pagehide', () => {
    if (p) save()
});
document.addEventListener('visibilitychange', () => {
    if (document.hidden && p) save()
});

function header() {
    let list = all();
    $('#library').innerHTML = `<select data-act="project">${projects.map(b=>`<option value="${b.id}" ${p===b?'selected':''}>${esc(name(b.root))}</option>`).join('')}</select>` + btn('new', '+ Проект') + btn('demo', 'Пример') + btn('copyBook', 'Копия') + btn('removeBook', 'Удалить проект') + btn('import', 'Импорт') + btn('json', '↓ JSON') + btn('md', '↓ Markdown');
    $('#tools').innerHTML = modes.map((m, i) => btn('mode', m, i, i === mode ? 'on' : '')).join('') + btn('undo', '↶ Отмена') + btn('screen', '⛶') + `<small>${types.slice(1).map((t,i)=>t+': '+list.filter(x=>x.d===i+1).length).join(' · ')}</small>`
}
const add = x => x.d < 3 ? btn('add', '+ ' + types[x.d + 1], x.id) : '',
    toggle = x => x.kids.length ? btn('fold', fold.has(x.id) ? '▸' : '▾', x.id) : '',
    style = x => `style="--c:${colors[x.d]}"`;

function outline(x) {
    if (query && !JSON.stringify(x).toLowerCase().includes(query)) return '';
    return `<div ${style(x)}><div class="row">${toggle(x)}${btn('go',name(x)+(x.kids.length?' · '+x.kids.length:''),x.id,n===x?'on':'')}</div>${query||!fold.has(x.id)?'<div class="branch">'+x.kids.map(outline).join('')+'</div>':''}</div>`
}

function field(k, v, label = k) {
    return `<label>${esc(label)}<textarea data-k="${esc(k)}">${esc(v)}</textarea></label>`
}

function dynamic() {
    return '<b>Пути</b>' + n.paths.map((v, i) => field('path:' + i, v, 'Путь ' + (i + 1)) + btn('delPath', 'Удалить путь', i)).join('') + btn('path', '+ Путь') + '<hr><b>Исходы</b>' + n.results.map((v, i) => `<article><select data-k="kind:${i}">${opts(outcomes,v.kind)}</select>${field('text:'+i,v.text,'Что произойдёт')}${field('price:'+i,v.price,'Цена')}${btn('delResult','Удалить исход',i)}</article>`).join('') + btn('result', '+ Исход')
}

function editor() {
    let par = parent(n);
    return `<div class="split"><aside><input id="search" placeholder="Поиск по ветвям" value="${esc(query)}"><div class="bar">${controls()}</div><div id="nav">${outline(p.root)}</div></aside><section id="edit"><div class="bar">${path(n).map(x=>btn('go',name(x),x.id)).join(' › ')}</div><b style="color:${colors[n.d]}">${types[n.d]}</b><input data-k="title" aria-label="Название" placeholder="Название" value="${esc(n.title)}"><div class="bar"><select data-k="status">${opts(statuses,n.status)}</select>${add(n)}${par?btn('up','↑')+btn('down','↓')+btn('dup','Копия ветви')+btn('delete','Удалить ветвь'):''}</div>${par?`Родитель: <select data-act="move">${all().filter(x=>x.d===n.d-1).map(x=>`<option value="${x.id}" ${x===par?'selected':''}>${esc(path(x).map(name).join(' / '))}</option>`).join('')}</select><details><summary>Контекст родителя</summary>${['Проблема','Цель партии','Ставка','Финальная точка'].map(k=>`<p>${k}: ${esc(par.f[k]||'—')}</p>`).join('')}</details>`:''}${n.d===3?`<select data-k="scene">${opts(scenes,n.scene)}</select><label><input style="width:auto;display:inline" type="checkbox" data-k="rest" ${n.rest?'checked':''}> Передышка</label>`:''}${field('Описание',n.f['Описание'])}${groups.map(([g,...keys],i)=>`<details data-group="${i}" ${openGroups.has(i)?'open':''}><summary>${g}</summary>${keys.map(k=>field(k,n.f[k],label(n,k))).join('')}${i===2?dynamic():''}</details>`).join('')}<b>Влияние дочерних узлов</b>${n.kids.map(x=>`<p>${btn('go',name(x),x.id)} ${esc(x.f['Изменение у родителя']||x.f['Сдвиг родителя']||'—')}</p>`).join('')}${add(n)}</section></div>`
}
const label = (x, k) => !x.d && k === 'Сдвиг родителя' ? 'Новое равновесие мира' : k,
    controls = () => btn('collapse', 'Свернуть') + btn('expand', 'Раскрыть');

function tree(x) {
    return `<div class="twig"><div class="card" ${style(x)}><b>${types[x.d]}</b> · ${esc(x.status)}<p>${btn('go',name(x),x.id,n===x?'on':'')}</p>${full?esc([x.f['Проблема'],x.f['Финальная точка']].filter(Boolean).join(' → ')):''}<div>${toggle(x)} ${x.kids.length||''} ${add(x)}</div></div>${x.d<depth&&x.kids.length&&!fold.has(x.id)?'<div class="tree">'+x.kids.map(tree).join('')+'</div>':''}</div>`
}

function text(x) {
    let lines = [types[x.d] + ' · ' + x.status + (x.d === 3 ? ' · ' + x.scene + (x.rest ? ' · Передышка' : '') : '')];
    for (let k of ['Описание', ...groups.flatMap(g => g.slice(1))]) {
        if (x.f[k]) lines.push(label(x, k) + ': ' + x.f[k]);
        if (k === 'Финальная точка') lines.push(...x.paths.map(v => 'Путь: ' + v), ...x.results.map(v => v.kind + ': ' + v.text + ' · Цена: ' + v.price))
    }
    return lines.join('\n\n')
}

function issues(x) {
    if (x.status === statuses[5]) return [];
    let keys = ['Финальная точка'];
    if (!x.rest) keys.push('Проблема', 'Ставка');
    if (x.d) keys.push('Сдвиг родителя');
    if (x.status === statuses[4]) keys.push('Что произошло');
    let a = keys.filter(k => !x.f[k]?.trim());
    if (!x.title.trim()) a.push('Название');
    if (!x.rest) {
        if (x.paths.filter(v => v.trim()).length < 2) a.push('Меньше двух путей');
        if (!x.results.length) a.push('Нет исходов');
        if (x.results.some(v => !v.price.trim())) a.push('Не указана цена')
    }
    return a
}

function render(keep = false) {
    last = '';
    let pos = ['aside', '#edit', '#map'].map(s => [$(s)?.scrollLeft || 0, $(s)?.scrollTop || 0]);
    header();
    let list = walk(branch ? n : p.root);
    if (!mode) main.innerHTML = editor();
    if (mode === 1) main.innerHTML = `<div class="bar">${controls()} До: ${select('depth',types,types[depth])}${btn('minus','−')}${btn('plus','+')}${btn('fit','Вписать')}${btn('full',full?'Компактно':'Подробно')}</div><div id="map"><div id="forest" class="tree" style="zoom:${zoom}">${tree(p.root)}</div></div>`;
    if (mode === 2) main.innerHTML = '<div class="bar">' + btn('branch', branch ? 'Всё дерево' : 'Ветка: ' + name(n)) + select('filter', ['Все', ...statuses], filter) + btn('print', 'Печать / PDF') + '</div>' + list.filter(x => filter === 'Все' || x.status === filter).map(x => `<article ${style(x)}><small>${esc(path(x).map(name).join(' › '))}</small><h2>${esc(name(x))}</h2>${esc(text(x))}\n${btn('go','Редактировать',x.id)}</article>`).join('');
    if (mode === 3) main.innerHTML = '<p>Подсказки, не обязательные требования. Отброшенные ветви проверяются по статусу каждого узла.</p>' + (all().filter(x => issues(x).length).map(x => `<article>${btn('go',path(x).map(name).join(' › '),x.id)}\n${issues(x).join(' · ')}</article>`).join('') || 'Замечаний нет');
    if (keep)['aside', '#edit', '#map'].forEach((s, i) => $(s)?.scrollTo(...pos[i]));
    else if (!mode) $('#nav .on')?.scrollIntoView({
        block: 'nearest'
    });
    else if (mode === 1) $('#map').scrollLeft = ($('#map').scrollWidth - $('#map').clientWidth) / 2
}
main.addEventListener('toggle', e => {
    let i = e.target.dataset.group;
    if (i !== undefined && e.target.isConnected) openGroups[e.target.open ? 'add' : 'delete'](+i)
}, true);

function changed() {
    save();
    render(true)
}
document.oninput = e => {
    let t = e.target,
        k = t.dataset.k;
    if (t.id === 'search') {
        query = t.value.toLowerCase();
        $('#nav').innerHTML = outline(p.root);
        return
    }
    if (!k) return;
    snapshot(k);
    let [a, i] = k.split(':');
    if (i !== undefined) {
        if (a === 'path') n.paths[i] = t.value;
        else n.results[i][a] = t.value
    } else if (k === 'rest') n.rest = t.checked;
    else if (['title', 'scene', 'status'].includes(k)) n[k] = t.value;
    else n.f[k] = t.value;
    if (k === 'title') {
        $('#nav').innerHTML = outline(p.root);
        header();
        $('#edit .bar .on')?.removeAttribute('class');
        $('#edit .bar button:last-child').textContent = name(n)
    }
    clearTimeout(timer);
    $('#save').textContent = 'Сохранение…';
    timer = setTimeout(save, 350)
};
document.onchange = e => {
    let t = e.target,
        v = t.value;
    switch (t.dataset.act) {
        case 'project':
            return use(projects.find(x => x.id === v));
        case 'depth':
            depth = types.indexOf(v);
            break;
        case 'filter':
            filter = v;
            break;
        case 'move':
            snapshot();
            let old = parent(n);
            old.kids.splice(old.kids.indexOf(n), 1);
            find(v).kids.push(n);
            fold.delete(v);
            return changed();
        default:
            return
    }
    render()
};

function download(data, ext) {
    let a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], {
        type: 'text/plain;charset=utf-8'
    }));
    a.download = name(p.root) + '.' + ext;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}

function copy(x) {
    let y = clone(x);
    for (let z of walk(y)) z.id = uid();
    y.title = name(x) + ' (копия)';
    return y
}
document.onclick = e => {
    let b = e.target.closest('button');
    if (!b) return;
    let {
        a,
        id
    } = b.dataset, x = id ? find(id) : n, par = parent(n), i = par?.kids.indexOf(n);
    switch (a) {
        case 'new':
            return create(node(0));
        case 'demo':
            return create(demo());
        case 'copyBook':
            return create(copy(p.root));
        case 'removeBook':
            if (!confirm('Удалить весь проект «' + name(p.root) + '»? Отменить нельзя.')) return;
            clearTimeout(timer);
            if (db) db.transaction('books', 'readwrite').objectStore('books').delete(p.id);
            projects = projects.filter(y => y !== p);
            p = null;
            return projects.length ? use(projects[0]) : create(node(0));
        case 'json':
            return download(JSON.stringify(p, null, 2), 'json');
        case 'md':
            return download(all().map(y => '#'.repeat(y.d + 1) + ' ' + name(y) + '\n\n' + text(y)).join('\n\n'), 'md');
        case 'import':
            return $('#file').click();
        case 'screen':
            if (document.fullscreenElement) document.exitFullscreen();
            else document.documentElement.requestFullscreen?.().catch(() => alert('Откройте страницу отдельно'));
            return;
        case 'print':
            return print();
        case 'mode':
            mode = +id;
            return render();
        case 'go':
            n = x;
            mode = 0;
            query = '';
            path(n).forEach(z => fold.delete(z.id));
            return render();
        case 'fold':
            fold[fold.has(id) ? 'delete' : 'add'](id);
            return render(true);
        case 'collapse':
            fold = new Set(all().map(y => y.id));
            return render();
        case 'expand':
            fold.clear();
            depth = 3;
            return render();
        case 'branch':
            branch = !branch;
            return render();
        case 'full':
            full = !full;
            return render();
        case 'plus':
        case 'minus':
            zoom = Math.max(.05, Math.min(3, zoom * (a === 'plus' ? 1.2 : 1 / 1.2)));
            return render(true);
        case 'fit':
            zoom = Math.min(1, $('#map').clientWidth / $('#forest').offsetWidth, $('#map').clientHeight / $('#forest').offsetHeight);
            return render();
        case 'undo':
            if (!historyList.length) return;
            let [r, key] = historyList.pop();
            p.root = r;
            n = find(key) || r;
            return changed();
        case 'delete':
            if (!confirm('Удалить узлов: ' + walk(n).length + '?')) return;
            break
    }
    snapshot();
    switch (a) {
        case 'add':
            n = node(x.d + 1);
            x.kids.push(n);
            fold.delete(x.id);
            mode = 0;
            query = '';
            save();
            render();
            return $('[data-k=title]').focus();
        case 'dup':
            n = copy(n);
            par.kids.splice(i + 1, 0, n);
            break;
        case 'delete':
            par.kids.splice(i, 1);
            n = par;
            break;
        case 'up':
        case 'down':
            par.kids.splice(i, 1);
            par.kids.splice(Math.max(0, i + (a === 'up' ? -1 : 1)), 0, n);
            break;
        case 'path':
            n.paths.push('');
            break;
        case 'delPath':
            n.paths.splice(+id, 1);
            break;
        case 'result':
            n.results.push({
                kind: outcomes[0],
                text: '',
                price: ''
            });
            break;
        case 'delResult':
            n.results.splice(+id, 1);
            break
    }
    changed()
};
$('#file').onchange = async e => {
    let f = e.target.files[0];
    if (!f) return;
    e.target.value = '';
    try {
        let book = JSON.parse(await f.text());

        function check(x, d) {
            let str = v => typeof v === 'string';
            if (d > 3 || x.d !== d || !str(x.title) || !statuses.includes(x.status) || !scenes.includes(x.scene) || typeof x.rest !== 'boolean' || !x.f || x.f.constructor !== Object || !Object.values(x.f).every(str) || !x.paths.every(str) || !x.results.every(v => outcomes.includes(v.kind) && str(v.text) && str(v.price)) || !Array.isArray(x.kids)) throw Error();
            x.id = uid();
            x.kids.forEach(y => check(y, d + 1))
        }
        if (book.version !== 1) throw Error();
        check(book.root, 0);
        create(book.root)
    } catch {
        alert('Не удалось импортировать: нужен JSON этой версии конструктора.')
    }
};
let drag;
main.onpointerdown = e => {
    let m = $('#map');
    if (m && m.contains(e.target) && !e.target.closest('button') && e.pointerType === 'mouse') {
        drag = [e.clientX + m.scrollLeft, e.clientY + m.scrollTop];
        m.setPointerCapture(e.pointerId);
        e.preventDefault()
    }
};
main.onpointermove = e => {
    if (drag && $('#map')) $('#map').scrollTo(drag[0] - e.clientX, drag[1] - e.clientY)
};
main.onpointerup = main.onpointercancel = () => drag = null;
main.addEventListener('wheel', e => {
    let m = $('#map');
    if (!m || !m.contains(e.target) || e.ctrlKey) return;
    e.preventDefault();
    let old = zoom,
        r = m.getBoundingClientRect(),
        x = e.clientX - r.left,
        y = e.clientY - r.top;
    zoom = Math.max(.05, Math.min(3, zoom * (e.deltaY > 0 ? .9 : 1.1)));
    let l = (m.scrollLeft + x) * zoom / old - x,
        t = (m.scrollTop + y) * zoom / old - y;
    $('#forest').style.zoom = zoom;
    m.scrollTo(l, t)
}, {
    passive: false
});