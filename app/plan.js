const rooms = bundle.rooms.sort((a, b) => a.name.localeCompare(b.name, 'en', {numeric:true}));
const normalize = value => String(value).toLocaleLowerCase('tr-TR').replaceAll('ı','i')
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]/g,'');
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();

function decodeCSV(bytes) {
  const utf16 = bytes[0] === 255 && bytes[1] === 254 ? 'utf-16le' :
    bytes[0] === 254 && bytes[1] === 255 ? 'utf-16be' : null;
  if (utf16) return new TextDecoder(utf16).decode(bytes);
  try {
    return new TextDecoder('utf-8', {fatal:true}).decode(bytes);
  } catch {
    return new TextDecoder('windows-1254').decode(bytes);
  }
}

async function readBook(file) {
  const ext = file.name.split('.').pop().toLowerCase();
  if (!['xlsx','xls','csv'].includes(ext)) throw Error('XLSX, XLS veya CSV türünde bir dosya seçin.');
  if (file.size > 25 * 1024 * 1024) throw Error('Dosya 25 MB sınırını aşıyor. Öğrenci listesini ayrı bir CSV olarak kaydedin.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const csv = ext === 'csv';
  const book = XLSX.read(csv ? decodeCSV(bytes) : bytes, {
    type:csv ? 'string' : 'array', raw:true, cellText:true, cellFormula:false, dense:true
  });
  if (!book.SheetNames.length) throw Error('Dosyada çalışma sayfası bulunamadı.');
  return book;
}

function sheetRows(book, name) {
  const sheet = book.Sheets[name];
  const cells = sheet['!data'] || [];
  const rows = [];
  cells.forEach((row,index) => {
    if (!row) return;
    const values = [];
    row.forEach((cell,col) => {
      if (!cell || cell.v == null) return;
      const formatted = cell.w ?? cell.v;
      const val = typeof cell.v === 'number' && Number.isInteger(cell.v) && !/^0\d+$/.test(formatted)
        ? String(cell.v) : clean(formatted);
      if (val) values[col] = val;
    });
    if (values.length) rows.push({values, line:index + 1});
  });
  return rows;
}

const columnTypes = {
  number:['number','id','ogrencino','ogrno','ogrnumarasi','ogrencinumarasi','ogrencinumara','ogrenciid','ogrencikimlikno','okulno','numara','numarasi','no','studentnumber','studentid','studentno','idnumber','studentidnumber','ogrencinumarasiid'],
  name:['name','adsoyad','adisoyadi','advesoyad','adivesoyadi','ogrenci','ogrenciadi','ogrenciadsoyad','ogrenciadisoyadi','fullname','studentname','nameandsurname','namesurname','ad','adi','firstname','givenname','isim','isimsoyisim'],
  last:['soyad','soyadi','soyisim','lastname','surname','familyname','ogrencisoyadi']
};
function guessColumns(rows) {
  let best;
  for (let index = 0; index < Math.min(rows.length, 25); index++) {
    const labels = rows[index].values.map(normalize);
    const guess = {};
    for (const [key,aliases] of Object.entries(columnTypes)) {
      guess[key] = labels.findIndex(label => aliases.includes(label));
    }
    const score = Number(guess.number >= 0) + Number(guess.name >= 0);
    if (!best || score > best.score) best = {...guess,score,index};
    if (score === 2) break;
  }
  return best;
}

function parseStudents(rows, columns, header) {
  const keys = [columns.number, columns.name];
  if (columns.last >= 0) keys.push(columns.last);
  if (keys.some(i => i < 0) || new Set(keys).size !== keys.length) {
    throw Error('Numara ve ad için farklı sütunlar seçin. Soyad ayrıysa üçüncü bir sütun seçin.');
  }
  const seen = new Map();
  const students = [];
  for (const {values, line} of rows.slice(Number(header))) {
    const id = clean(values[columns.number]);
    const first = clean(values[columns.name]);
    const last = columns.last >= 0 ? clean(values[columns.last]) : '';
    if (!id && !first && !last) continue;
    const name = clean(first + ' ' + last).replace(/\s+\([a-z0-9._-]+\)$/, '');
    if (!name || !id || !first) throw Error(line + '. satırda ad veya numara eksik. Dosyayı veya sütun seçimini kontrol edin.');
    const key = id.toUpperCase();
    if (seen.has(key)) throw Error('Aynı öğrenci numarası ' + seen.get(key) + '. ve ' + line + '. satırlarda tekrarlanıyor.');
    seen.set(key, line);
    students.push({name,id});
  }
  if (!students.length) throw Error('Bu sayfada öğrenci bulunamadı.');
  return students;
}

function shuffle(items) {
  const array = [...items];
  const random = new Uint32Array(1);
  for (let i = array.length - 1; i > 0; i--) {
    const bound = Math.floor(2 ** 32 / (i + 1)) * (i + 1);
    do { crypto.getRandomValues(random); } while (random[0] >= bound);
    const j = random[0] % (i + 1);
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function assignStudents(students, selected) {
  // Each pass gives one more student to every room that still has space.
  const plans = selected.map(room => ({room, people:[], places:[]}));
  const order = shuffle(plans);
  const pool = shuffle(students);
  if (!plans.length || pool.length > selected.reduce((sum,room) => sum + room.seats.length,0)) {
    throw Error('Seçili salonların kapasitesi yetersiz.');
  }
  while (pool.length) {
    for (const plan of order) {
      if (pool.length && plan.people.length < plan.room.seats.length) plan.people.push(pool.pop());
    }
  }
  for (const plan of plans) {
    // Equalize occupancy across writable columns, including angled seating blocks.
    const groups = new Map();
    for (const seat of plan.room.seats) {
      const radians = seat.angle * Math.PI / 180;
      const key = seat.code[0] + Math.round(seat.x * Math.cos(radians) + seat.y * Math.sin(radians));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(seat);
    }
    const columns = shuffle([...groups.values()].map(shuffle));
    const available = [];
    while (available.length < plan.people.length) {
      for (const column of columns) if (column.length) available.push(column.pop());
    }
    const allocations = new Map(plan.people.map((student, i) => [available[i].code, student]));
    plan.places = plan.room.seats.map(seat => ({seat, student:allocations.get(seat.code)}));
  }
  return plans;
}

function binary(encoded) {
  return Uint8Array.from(atob(encoded), ch => ch.charCodeAt(0));
}

function wrapName(name, font, size, width) {
  const lines = [];
  let line = '';
  for (const word of name.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (font.widthOfTextAtSize(next, size) <= width) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const letter of word) {
      if (font.widthOfTextAtSize(line + letter, size) > width) {
        lines.push(line);
        line = '';
      }
      line += letter;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function prepareText(plans, regular, bold, title) {
  const supported = new Set(bold.getCharacterSet());
  const checkText = text => {
    const missing = Array.from(text).find(ch => !supported.has(ch.codePointAt(0)));
    if (missing) throw Error('PDF yazı tipinde “' + missing + '” karakteri bulunmuyor. Sınav adını ve öğrenci listesini kontrol edin.');
  };
  checkText(title);
  const filled = plans.flatMap(plan => plan.places.filter(place => place.student));
  for (const {student} of filled) checkText(student.name + student.id);
  for (let size = 10; size >= 6; size -= 0.25) {
    const fits = filled.every(place => {
      const {seat,student} = place;
      const width = seat.w - 12;
      if (regular.widthOfTextAtSize(student.id, size) > width) return false;
      place.lines = wrapName(student.name, bold, size, width);
      return (place.lines.length + 1) * size * 1.2 <= seat.h - 31;
    });
    if (fits) return size;
  }
  throw Error('Bir ad veya numara kutuya sığmıyor. Öğrenci listesinde çok uzun alanları kontrol edin.');
}

async function createPDF(plans, exam) {
  const {PDFDocument, rgb, degrees} = PDFLib;
  const pdf = await PDFDocument.create();
  pdf.setTitle(exam.title + ' - Exam Seating & Attendance');
  pdf.setCreator('SıraPlan');
  pdf.registerFontkit(fontkit);
  const regular = await pdf.embedFont(binary(bundle.regular));
  const bold = await pdf.embedFont(binary(bundle.bold));
  const size = prepareText(plans, regular, bold, exam.title);
  const color = rgb(.09,.16,.205);
  const titleSize = Math.min(12, 427 / bold.widthOfTextAtSize(exam.title,1));
  if (titleSize < 7) throw Error('Sınav adı başlık alanına sığmıyor. Lütfen kısaltın.');
  for (const {room,people,places} of plans) {
    const template = await PDFDocument.load(binary(room.pdf));
    const [page] = await pdf.copyPages(template,[0]);
    pdf.addPage(page);
    const top = page.getHeight();
    const header = (value,x,fontSize=11) => page.drawText(value,{x,y:top-70,font:bold,size:fontSize,color});
    header(exam.title,24,titleSize);
    header(exam.date.split('-').reverse().join('/'),486);
    header(exam.time,688);
    header(String(people.length),935);
    for (const {seat,student,lines} of places) {
      const {x,y,w,h,angle} = seat;
      const rotate = degrees(angle);
      const radians = angle * Math.PI / 180;
      const position = (dx,dy) => ({
        x:x + dx * Math.cos(radians) - dy * Math.sin(radians),
        y:y + dx * Math.sin(radians) + dy * Math.cos(radians), rotate
      });
      if (!student) {
        page.drawRectangle({...position(.65,.65), width:w - 1.3,height:h - 1.3,color:rgb(.933,.945,.949)});
        page.drawText(seat.code,{...position(w - 6 - bold.widthOfTextAtSize(seat.code,8),h-12),
          font:bold,size:8,color:rgb(.286,.376,.424)});
        continue;
      }
      const baseline = h - 15 - size;
      lines.forEach((line,i) => page.drawText(line,{
        ...position(6,baseline - i * size * 1.2),font:bold,size,color
      }));
      page.drawText(student.id,{...position(6,baseline - lines.length * size * 1.2 - 1),font:regular,size,color});
    }
  }
  return new Blob([await pdf.save()], {type:'application/pdf'});
}
