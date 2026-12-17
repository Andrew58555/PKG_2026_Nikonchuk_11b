import {area,insideRect} from '../core/geometry.js';
import {clipPolygon} from '../core/clip-polygons.js';

// Full precision is retained by the geometry engine and in the export;
// only displayed values are rounded.
export const fmt = n => Number(n.toFixed(8)).toString();
const point = p => `(${fmt(p.x)}; ${fmt(p.y)})`;
const vec = p => `(${fmt(p.x)}; ${fmt(p.y)})`;
const yes = b => b ? '1' : '0';
const table = (head, rows) => `<div class="calc-table"><table><thead><tr>${head.map(v=>`<th>${v}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const details = (title,body,open=false)=>`<details class="calc-details" ${open?'open':''}><summary>${title}</summary><div class="calc-body">${body}</div></details>`;
const sumArea = rings => rings.reduce((s,r)=>s+area(r),0);

export function originalContours(rings){
  if(!rings.length)return [];
  let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity;
  for(const ring of rings)for(const p of ring){xmin=Math.min(xmin,p.x);ymin=Math.min(ymin,p.y);xmax=Math.max(xmax,p.x);ymax=Math.max(ymax,p.y);}
  const margin=Math.max(1,(xmax-xmin)*.1,(ymax-ymin)*.1);
  // Resolve parity with a window larger than the whole subject. This also
  // works for same-direction nested contours and self-intersections.
  return clipPolygon(rings,{xmin:xmin-margin,ymin:ymin-margin,xmax:xmax+margin,ymax:ymax+margin});
}

export function polygonCalculations(rings,result,trace,original) {
 const r=trace.rect; const s0=sumArea(original),s1=sumArea(result);
 const n=result.reduce((n,ring)=>n+ring.length,0);
 const inputRows=rings.flatMap((ring,i)=>ring.map((p,j)=>[`P${i+1}.${j+1}`,fmt(p.x),fmt(p.y),insideRect(p.x,p.y,r)?'Внутри':'Снаружи']));
 const outputRows=result.flatMap((ring,i)=>ring.map((p,j)=>[`Q${i+1}.${j+1}`,fmt(p.x),fmt(p.y),area(ring)>0?'Внешняя граница':'Отверстие']));
 const kept=trace.pieces.filter(p=>p.kept).length;
 let intersectionsHtml=`<p class="note">Параметрическое представление: A + t(B−A) = C + u(D−C). r=B−A, s=D−C, q=C−A. Векторное произведение a×b = aₓbᵧ−aᵧbₓ; t=(q×s)/(r×s), u=(q×r)/(r×s). Пересечение отрезков допустимо при 0≤t,u≤1 (с учётом ε); параметры у концов ограничиваются диапазоном [0;1].</p>`;
 if(!trace.intersections.length)intersectionsHtml+='<p>Новых пересечений нет. Возможны полное включение или полное исключение; поэтому дальше проверяются обе стороны каждого участка ребра.</p>';
 else intersectionsHtml+=trace.intersections.map((z,i)=>{
   const params=z.parallel?
   `Коллинеарный случай: t=((I−A)·r)/(r·r) = ${fmt(z.t)}, u=((I−C)·s)/(s·s) = ${fmt(z.u)}. Общий конец или граница перекрытия.`:
   `r×s = ${fmt(z.den)}; q×s = ${fmt(z.nt)}; q×r = ${fmt(z.nu)}<br>t = ${fmt(z.nt)} / (${fmt(z.den)}) = ${fmt(z.t)}; u = ${fmt(z.nu)} / (${fmt(z.den)}) = ${fmt(z.u)}`;
   return `<div class="calc-intersection"><b>I${i+1}: ${z.first} × ${z.second}</b><div class="calc-math">A=${point(z.a)}, B=${point(z.b)}; C=${point(z.c)}, D=${point(z.d)}<br>r=${vec(z.r)}, s=${vec(z.s)}, q=${vec(z.q)}<br>${params}<br>x = ${fmt(z.a.x)} + ${fmt(z.t)}·(${fmt(z.r.x)}) = ${fmt(z.point.x)}<br>y = ${fmt(z.a.y)} + ${fmt(z.t)}·(${fmt(z.r.y)}) = ${fmt(z.point.y)}<br><strong>I${i+1} = ${point(z.point)}</strong></div></div>`;
 }).join('');
 const areaBody=rs=>rs.length?rs.map((ring,i)=>{
  const rows=ring.map((a,j)=>{const b=ring[(j+1)%ring.length],v=a.x*b.y-b.x*a.y;return [`${j+1} → ${(j+1)%ring.length+1}`,`${fmt(a.x)} · (${fmt(b.y)})`,`${fmt(b.x)} · (${fmt(a.y)})`,fmt(v)]});
  return `<h4>Контур ${i+1} · ${area(ring)>0?'внешний':'отверстие'}</h4>${table(['Ребро','xᵢ·yᵢ₊₁','xᵢ₊₁·yᵢ','Разность'],rows)}<p class="calc-math">S${i+1} = ½ · (${fmt(2*area(ring))}) = ${fmt(area(ring))}</p>`;
 }).join(''):'<p>Нет замкнутых контуров, S = 0.</p>';
 return `<div class="calc-summary"><div><span>Площадь до</span><strong>${fmt(s0)}</strong></div><div><span>Площадь после</span><strong>${fmt(s1)}</strong></div><div><span>Сохранено</span><strong>${s0>0?(100*s1/s0).toFixed(2)+'%':'—'}</strong></div><div><span>Контуры / вершины</span><strong>${result.length} / ${n}</strong></div></div>
 <p class="calc-math">Окно: X ∈ [${fmt(r.xmin)}; ${fmt(r.xmax)}], Y ∈ [${fmt(r.ymin)}; ${fmt(r.ymax)}]. ε = 10⁻⁷.</p>
 <p class="note">P — исходные вершины, Q — вычисленные вершины результата. Координаты в таблицах округлены до 8 знаков; вычисления и экспорт используют исходную точность.</p>
 ${details('1. Исходные координаты', table(['Вершина','X','Y','Относительно окна'],inputRows),true)}
 ${details(`2. Вычисление пересечений (${trace.intersections.length})`,`<p>Проверено пар рёбер: ${trace.pairChecks}. Общих концов соседних рёбер (обычные вершины): ${trace.sharedEndpoints}.</p>`+intersectionsHtml,true)}
 ${details(`3. Разбиение рёбер и выбор границы (${kept} из ${trace.pieces.length})`,`<p>Ребро делится по значениям t. Для середины каждого участка берём две точки слева/справа. Проверка F = «внутри окна» И «внутри фигуры по правилу чётности». Участок сохраняется, только если F слева ≠ F справа; направление выбирается так, чтобы материал оставался слева.</p>`+table(['Ребро','t₀ … t₁','Начало → конец','Точки проверки (слева / справа)','F сл. / F спр.','Решение'],trace.pieces.map(p=>[p.edge,`${fmt(p.t0)} … ${fmt(p.t1)}`,`${point(p.a)} → ${point(p.b)}`,`${point(p.lp)}<br>${point(p.rp)}`,`${yes(p.left)} / ${yes(p.right)}`,p.kept?`<strong>Оставить</strong><br>${p.reason}`:`Отбросить<br>${p.reason}`])) )}
 ${details('4. Координаты результирующих контуров', (result.length?table(['Вершина','X','Y','Тип контура'],outputRows):'<p class="calc-empty">Результат пуст: ни одного контура материала.</p>')+`<p class="note">Обход соединяет ориентированные участки в замкнутые контуры. Получено обходов: ${trace.walks.length}; замкнутых ненулевой площади: ${result.length}. Именно эти координаты рисуются на холсте и экспортируются.</p>`,true)}
 ${details('5. Расчёт площади (формула Гаусса)',`<p class="calc-math">S = ½ · Σ(xᵢyᵢ₊₁ − xᵢ₊₁yᵢ). Внешние контуры имеют положительную площадь, отверстия — отрицательную. Площадь материала равна сумме ориентированных площадей.</p><h4>До отсечения</h4><p class="note">Исходная область нормализована тем же алгоритмом в окне, охватывающем всю фигуру; вложенность учитывается по чётности.</p>${areaBody(original)}<p class="calc-math">S до = ${original.map(r=>'('+fmt(area(r))+')').join(' + ')||'0'} = ${fmt(s0)}</p><h4>После отсечения</h4>${areaBody(result)}<p class="calc-math">S после = ${result.map(r=>'('+fmt(area(r))+')').join(' + ')||'0'} = ${fmt(s1)}<br>${s0>0?`K = ${fmt(s1)} / ${fmt(s0)} · 100% = ${(100*s1/s0).toFixed(6)}%`:''}</p>`,true)}`;
}
