const $ = id => document.getElementById(id);
const result = document.querySelector('.result');
const selected = new Set();
let filter = '';
let chosenOnly = false;
let book;
let rows = [];
let students = [];
let revision = 0;
let activePlans = [];
let activeIndex = 0;
let downloadURL;
let loading = false;

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns,'svg');
  for (const [key,value] of Object.entries({viewBox:'0 0 24 24',stroke:'currentColor',fill:'none',
    'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(key,value);
  for (const [tag,attributes] of bundle.icons[name]) {
    const path = document.createElementNS(ns, tag);
    for (const [key,value] of Object.entries(attributes)) path.setAttribute(key,value);
    svg.append(path);
  }
  return svg;
}
document.querySelectorAll('[data-icon]').forEach(node => node.replaceWith(icon(node.dataset.icon)));
$('help').onclick = () => $('guide').showModal();
document.querySelectorAll('[data-close]').forEach(button => button.onclick = () => button.closest('dialog').close());

function message(id,text='') {
  $(id).textContent = text;
  $(id).hidden = !text;
}
function selectRooms() {
  return rooms.filter(room => selected.has(room.name));
}
function capacity() {
  return selectRooms().reduce((sum,room) => sum + room.seats.length,0);
}
function updateStats() {
  $('students').textContent = students.length;
  $('count').textContent = selected.size;
  $('capacity').textContent = capacity();
  $('clear').hidden = !selected.size;
  $('viewchosen').disabled = !selected.size;
  $('viewchosen').textContent = chosenOnly ? 'Tümünü göster' : 'Seçilenler (' + selected.size + ')';
  $('viewchosen').setAttribute('aria-pressed',chosenOnly);
  const missing = students.length - capacity();
  message('notice',selected.size && missing > 0 ? missing + ' öğrenci için daha yer gerekiyor. Ek salon seçin.' : '');
}

function showRooms(resetScroll=false) {
  const query = normalize($('query').value);
  let count = 0;
  for (const button of $('grid').children) {
    const name = button.dataset.name;
    button.hidden = chosenOnly ? !selected.has(name) :
      !name.startsWith(filter) || !normalize(name).includes(query);
    button.setAttribute('aria-pressed',selected.has(name));
    if (!button.hidden) count++;
  }
  $('empty').hidden = !!count;
  $('shown').textContent = count + ' salon';
  if (resetScroll) $('scroll').scrollTop = 0;
  updateStats();
}
for (const room of rooms) {
  const button = element('button','room');
  button.type = 'button';
  button.dataset.name = room.name;
  const capacityLabel = element('span','seats');
  capacityLabel.append(icon('Armchair'),room.seats.length + ' kişi' + (room.name === 'MSB216' ? ' (tahmini)' : ''));
  const tick = element('span','tick');
  tick.append(icon('Check'));
  button.append(element('b','',room.name),capacityLabel,tick);
  button.onclick = () => {
    if (selected.has(room.name)) selected.delete(room.name);
    else selected.add(room.name);
    if (!selected.size) chosenOnly = false;
    showRooms();
  };
  $('grid').append(button);
}
function useFilter(value) {
  filter = value;
  for (const tab of $('filters').children) tab.setAttribute('aria-pressed',tab.dataset.filter === filter);
}
for (const tab of $('filters').children) {
  tab.onclick = () => {
    chosenOnly = false;
    useFilter(tab.dataset.filter);
    $('query').value = '';
    showRooms(true);
  };
}
$('query').oninput = () => {
  chosenOnly = false;
  showRooms(true);
};
$('clear').onclick = () => {
  selected.clear();
  chosenOnly = false;
  showRooms();
};
$('viewchosen').onclick = () => {
  chosenOnly = !chosenOnly;
  useFilter('');
  $('query').value = '';
  showRooms(true);
};
showRooms();

$('example').onclick = () => {
  const file = new Blob(['\uFEFFÖğrenci Numarası;Ad Soyad\r\n10001;Deniz Kaya\r\n10002;Yağmur Öz\r\n10003;Ali Can Şahin\r\n10004;Ece Çelik\r\n'],{type:'text/csv;charset=utf-8'});
  const link = element('a');
  link.href = URL.createObjectURL(file);
  link.download = 'ornek-ogrenci-listesi.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href),30000);
};

function removeFile() {
  revision++;
  book = null;
  rows = [];
  students = [];
  $('file').value = '';
  $('loaded').hidden = true;
  $('drop').hidden = false;
  $('sheet').replaceChildren();
  $('sample').replaceChildren();
  $('filecount').textContent = '';
  $('filename').textContent = '';
  message('fileerror');
  updateStats();
}
function getMapping() {
  return {number:Number($('idcol').value),name:Number($('namecol').value),last:Number($('lastcol').value)};
}

function renderSample() {
  const table = element('table');
  const labels = ['Numara','Ad soyad'];
  const head = element('tr');
  for (const label of labels) head.append(element('th','',label));
  table.append(head);
  const columns = getMapping();
  for (const {values} of rows.slice(Number($('hasheader').checked))) {
    const row = element('tr');
    const fullName = clean([values[columns.name],values[columns.last]].join(' '));
    row.append(element('td','',values[columns.number] || '—'),element('td','',fullName || '—'));
    table.append(row);
  }
  $('sample').replaceChildren(table);
  message('maperror');
}
function inspect() {
  if (!rows.length) return;
  renderSample();
  $('mapping').showModal();
}
function acceptList() {
  const list = parseStudents(rows,getMapping(),$('hasheader').checked);
  students = list;
  $('filecount').textContent = students.length + ' öğrenci yüklendi';
  message('fileerror');
  updateStats();
}

function loadSheet() {
  students = [];
  updateStats();
  message('fileerror');
  rows = sheetRows(book,$('sheet').value);
  $('filecount').textContent = 'Sütunları kontrol edin';
  $('inspect').hidden = !rows.length;
  if (!rows.length) {
    message('fileerror','Bu sayfa boş. Başka bir sayfa veya dosya seçin.');
    return;
  }
  const guess = guessColumns(rows);
  if (guess.score) rows = rows.slice(guess.index);
  $('hasheader').checked = guess.score > 0;
  const cols = [...new Set(rows.flatMap(row => Object.keys(row.values).map(Number)))].sort((a,b) => a-b);
  for (const field of ['idcol','namecol','lastcol']) {
    const input = $(field);
    input.replaceChildren(new Option(field === 'lastcol' ? 'Ayrı değil' : 'Seçin',-1));
    for (const col of cols) input.add(new Option(XLSX.utils.encode_col(col) + ' · ' + (rows[0].values[col] || '—'),col));
  }
  $('idcol').value = guess.number >= 0 ? guess.number : cols.find(c => c !== guess.name) ?? -1;
  $('namecol').value = guess.name >= 0 ? guess.name : cols.find(c => c !== Number($('idcol').value)) ?? -1;
  $('lastcol').value = guess.last;
  $('mappinghint').textContent = 'Sütunları kontrol edin. Aşağıda içe aktarılacak öğrenci listesini görebilirsiniz.';
  if (guess.score < 2) {
    inspect();
    return;
  }
  try { acceptList(); } catch(error) { message('fileerror',error.message); }
}
$('sheet').onchange = loadSheet;
$('inspect').onclick = inspect;
$('remove').onclick = removeFile;
for (const id of ['idcol','namecol','lastcol','hasheader']) $(id).onchange = renderSample;
$('apply').onclick = () => {
  try {
    acceptList();
    $('mapping').close();
  } catch (error) { message('maperror',error.message); }
};
$('mapping').onclose = () => {
  if (!students.length && book) message('fileerror','Devam etmek için öğrenci sütunlarını kontrol edip listeyi onaylayın.');
};
async function upload(file) {
  if (!file || loading) return;
  removeFile();
  const request = revision;
  $('drop').disabled = true;
  try {
    const workbook = await readBook(file);
    if (request !== revision) return;
    book = workbook;
    $('drop').hidden = true;
    $('loaded').hidden = false;
    $('filename').textContent = file.name;
    for (const name of book.SheetNames) $('sheet').add(new Option(name,name));
    $('sheetwrap').hidden = book.SheetNames.length === 1;
    loadSheet();
  } catch (error) {
    if (request !== revision) return;
    removeFile();
    message('fileerror', /^(XLSX|Dosya |Dosyada )/.test(error.message) ? error.message :
      'Liste okunamadı. Dosyanın geçerli ve parola korumasız olduğunu kontrol edin.');
  } finally {
    $('drop').disabled = false;
  }
}
$('drop').onclick = () => $('file').click();
$('file').onchange = event => upload(event.target.files[0]);
for (const name of ['dragover','drop']) window.addEventListener(name, event => event.preventDefault());
$('drop').ondragover = () => $('drop').classList.add('drag');
$('drop').ondragleave = () => $('drop').classList.remove('drag');
$('drop').ondrop = event => {
  $('drop').classList.remove('drag');
  upload(event.dataTransfer.files[0]);
};

function renderResult() {
  const plan = activePlans[activeIndex];
  for (const [index,button] of Array.from($('tabs').children).entries()) button.setAttribute('aria-pressed',index === activeIndex);
  const query = normalize($('find').value);
  const floor = $('floor');
  floor.replaceChildren();
  const pins = new Map();
  const seats = plan.room.seats;
  const top = plan.room.boardTop;
  const board = element('span','board','Tahta');
  board.style[top ? 'top':'bottom'] = '3%';
  floor.append(board);
  function highlight(code) {
    for (const button of [...pins.values(),...$('matches').children]) {
      button.classList.toggle('active',button.dataset.code === code);
    }
  }
  for (const {seat,student} of plan.places) {
    const pin = element('button',student ? 'pin':'pin free',seat.code);
    pin.dataset.code = seat.code;
    pin.title = student ? student.name + ' · ' + student.id : 'Boş';
    pin.disabled = !student;
    pin.style.left = (seat.x+1)/1191*100 + '%';
    pin.style.bottom = (seat.y+1)/842*100 + '%';
    pin.style.width = (seat.w-3)/1191*100 + '%';
    pin.style.height = (seat.h-3)/842*100 + '%';
    pin.style.transform = 'rotate(' + (-seat.angle) + 'deg)';
    pin.onclick = () => {
      if ($('find').value) {
        $('find').value = '';
        renderResult();
        $('floor').querySelector('[data-code="'+seat.code+'"]').click();
        return;
      }
      highlight(seat.code);
      $('matches').querySelector('[data-code="'+seat.code+'"]')?.scrollIntoView({block:'nearest'});
    };
    floor.append(pin);
    pins.set(seat.code,pin);
  }
  const list = $('matches');
  list.replaceChildren();
  const occupied = plan.places.filter(place => place.student)
    .sort((a,b) => a.student.name.localeCompare(b.student.name,'tr'));
  for (const {student,seat} of occupied) {
    if (query && ![student.name,student.id,seat.code].some(value => normalize(value).includes(query))) continue;
    const item = element('button','match');
    const person = element('span','',student.name);
    person.append(element('small','',student.id));
    item.dataset.code = seat.code;
    item.append(element('b','',seat.code),person);
    item.onclick = () => highlight(seat.code);
    list.append(item);
    if (query) pins.get(seat.code).classList.add('active');
  }
  if (!list.childElementCount) list.append(element('p','empty',query ? 'Bu salonda eşleşme bulunamadı.' : 'Bu salona öğrenci atanmadı.'));
}
$('find').oninput = renderResult;
function showResult(plans,exam,url) {
  activePlans = plans;
  activeIndex = 0;
  $('find').value = '';
  $('tabs').replaceChildren();
  plans.forEach((plan,index) => {
    const button = element('button','',plan.room.name + ' · ' + plan.people.length);
    button.onclick = () => {
      activeIndex = index;
      renderResult();
    };
    $('tabs').append(button);
  });
  $('desc').textContent = [exam.title,exam.date.split('-').reverse().join('.'),exam.time,students.length + ' öğrenci',plans.length + ' sayfa'].join(' · ');
  $('save').download = exam.title.replace(/[^\p{L}\p{N}-]+/gu,'_').slice(0,75) + '_' + exam.date + '.pdf';
  $('save').href = url;
  if (downloadURL) URL.revokeObjectURL(downloadURL);
  downloadURL = url;
  renderResult();
  $('planner').hidden = true;
  result.hidden = false;
  window.scrollTo(0,0);
}
$('edit').onclick = () => {
  $('planner').hidden = false;
  result.hidden = true;
  updateStats();
};
$('reshuffle').onclick = () => generate(true);
$('planner').onsubmit = event => {
  event.preventDefault();
  generate(false);
};
async function generate(again) {
  if (loading) return;
  const exam = {title:clean($('exam').value),date:$('date').value,time:$('time').value};
  const selectedRooms = selectRooms();
  const notice = again ? 'resultnote' : 'notice';
  message(notice);
  if (!students.length) return message(notice,'Önce öğrenci listesini yükleyip sütunları kontrol edin.');
  if (!exam.title || !$('planner').reportValidity()) {
    if (!exam.title) {
      $('exam').focus();
      message(notice,'Sınav adını girin.');
    }
    return;
  }
  if (!selectedRooms.length) return message(notice,'En az bir salon seçin.');
  if (students.length > capacity()) return updateStats();
  const button = again ? $('reshuffle') : $('generate');
  const oldContents = Array.from(button.childNodes);
  button.textContent = 'PDF hazırlanıyor…';
  loading = true;
  $('planner').inert = result.inert = true;
  try {
    await new Promise(resolve => setTimeout(resolve,40));
    const plans = assignStudents(students,selectedRooms);
    const blob = await createPDF(plans,exam);
    showResult(plans,exam,URL.createObjectURL(blob));
  } catch (error) {
    console.error(error);
    message(notice,error.message.startsWith('PDF yazı') || error.message.startsWith('Sınav adı') ||
      error.message.startsWith('Bir ad') ? error.message : 'PDF oluşturulamadı. Listeyi ve sınav bilgilerini kontrol edin.');
  } finally {
    button.replaceChildren(...oldContents);
    loading = false;
    $('planner').inert = result.inert = false;
  }
}
