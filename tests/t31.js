/* © 2026 David Sichynava Все права защищены. */
/* коммуникации и ригели достаются тому помещению, в котором лежат, даже если контуры не замкнуты */
const path = require('path'), fs = require('fs');
const C = require(path.join(__dirname, '..', 'build', 'public', 'js', 'core.js'));
let bad = 0; const ok = (c, t) => { console.log((c ? '  ✓ ' : '  ✗ ') + t); if (!c) bad++; };

const f = C.makeFile('01_Объект.dxf', fs.readFileSync(path.join(__dirname, 'fixtures', 'two_rooms.dxf'), 'utf8'));
C.assemble([f]);
const m = C.build([f], {});
const rooms = m.loops.filter(l => l.kind === 'room');
console.log('два помещения в одном файле, оба с разрывом контура');
ok(rooms.length === 2, 'помещений: ' + rooms.length);
ok(rooms.every(l => !l.closed), 'оба контура не замкнуты (как в реальном замере)');

console.log('светильник попадает в своё помещение, а не в первое в списке');
const c = m.comms.find(q => q.surface === 'ceiling');
ok(!!c, 'светильник на потолке найден');
const own = rooms.find(l => Math.hypot(l.cen[0] - c.p[0], l.cen[1] - c.p[1]) < 2000);
ok(c.loop === own.id, `назначено «${rooms.find(l => l.id === c.loop)?.name}», лежит в «${own.name}»`);
ok(own !== rooms[0], 'светильник лежит не в первом помещении списка (иначе проверка ничего не ловит)');

console.log(bad ? `\nНе пройдено: ${bad}` : '\nВсё пройдено.');
process.exit(bad ? 1 : 0);
