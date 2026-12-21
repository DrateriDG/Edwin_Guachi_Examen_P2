const API = 'http://localhost:3000/api';
const ESTADOS = { programado: 'Programado', en_vuelo: 'En vuelo', aterrizado: 'Aterrizado', cancelado: 'Cancelado' };
const $ = s => document.querySelector(s);
const form = $('#vuelo'), filtros = $('#filtros');
let pagina = 1, editando = null, vuelos = [], pendientes = 0;

const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const mensaje = (texto, tipo = 'ok') => { $('#msg').textContent = texto; $('#msg').className = tipo; };

async function api(url, opciones) {
  $('#spinner').hidden = !++pendientes;
  try {
    const r = await fetch(API + url, { headers: { 'Content-Type': 'application/json' }, ...opciones })
      .catch(() => { throw new Error('No se pudo conectar con el servidor'); });
    const datos = r.status === 204 ? null : await r.json();
    if (!r.ok) throw Object.assign(new Error(datos.error), { detalles: datos.detalles });
    return datos;
  } finally {
    $('#spinner').hidden = !--pendientes;
  }
}

async function listar() {
  const q = new URLSearchParams([...new FormData(filtros)].filter(([, v]) => v));
  q.set('page', pagina);
  const r = await api('/vuelos?' + q);
  if (pagina > r.pages) { pagina = r.pages; return listar(); }
  vuelos = r.data;
  $('#filas').innerHTML = vuelos.map(v => `<tr>
    <td><b>${esc(v.numero_vuelo)}</b></td><td>${esc(v.aerolinea)}</td>
    <td>${esc(v.origen)} a ${esc(v.destino)}</td>
    <td>${v.fecha_salida.slice(0, 16)}</td><td>${v.fecha_llegada.slice(0, 16)}</td>
    <td><span class="estado ${v.estado}">${ESTADOS[v.estado]}</span></td>
    <td>${v.capacidad}</td><td>$${v.precio_base}</td>
    <td><button class="sec" data-editar="${v.id}">Editar</button> <button class="peligro" data-borrar="${v.id}">Eliminar</button></td>
  </tr>`).join('') || '<tr><td colspan="9">No hay vuelos con esos filtros.</td></tr>';
  $('#pagina').textContent = `Página ${r.page} de ${r.pages} (${r.total} vuelos)`;
  $('#ant').disabled = r.page <= 1;
  $('#sig').disabled = r.page >= r.pages;
}

async function estadisticas() {
  const s = await api('/estadisticas');
  const dato = (n, t) => `<div><strong>${n}</strong>${esc(t)}</div>`;
  $('#stats').innerHTML = dato(s.total_vuelos, 'Vuelos') + dato(s.capacidad_total, 'Asientos') +
    dato('$' + s.precio_promedio, 'Precio promedio') +
    s.por_estado.map(e => dato(e.total, ESTADOS[e.estado])).join('') +
    `<p>${s.por_aerolinea.map(a => `${esc(a.aerolinea)}: ${a.total}`).join(', ')}</p>`;
}

const cargar = () => Promise.all([listar(), estadisticas()]).catch(e => mensaje(e.message, 'error'));

function abrir(v) {
  editando = v?.id ?? null;
  form.reset();
  $('#errores').textContent = '';
  $('#titulo').textContent = v ? 'Editar vuelo' : 'Registrar vuelo';
  if (v) for (const campo of form.querySelectorAll('[name]')) {
    const valor = v[campo.name];
    campo.value = campo.type === 'datetime-local' ? valor.slice(0, 16).replace(' ', 'T') : valor;
  }
  $('#dialogo').showModal();
}

function validar(d) {
  const e = [];
  if (!/^[A-Z]{2}\d{4}$/i.test(d.numero_vuelo)) e.push('Número de vuelo: formato AA1234.');
  if (!d.aerolinea.trim()) e.push('Escribe la aerolínea.');
  if (!/^[A-Z]{3}$/i.test(d.origen) || !/^[A-Z]{3}$/i.test(d.destino)) e.push('Origen y destino: 3 letras.');
  else if (d.origen.toUpperCase() === d.destino.toUpperCase()) e.push('El destino debe ser distinto del origen.');
  if (!d.fecha_salida || !d.fecha_llegada) e.push('Completa las dos fechas.');
  else if (d.fecha_llegada <= d.fecha_salida) e.push('La llegada debe ser posterior a la salida.');
  if (!Number.isInteger(+d.capacidad) || +d.capacidad <= 0) e.push('Capacidad: entero mayor que cero.');
  if (d.precio_base === '' || +d.precio_base < 0) e.push('Precio: cero o más.');
  return e;
}

form.onsubmit = async ev => {
  ev.preventDefault();
  const d = Object.fromEntries(new FormData(form));
  const errores = validar(d);
  $('#errores').textContent = errores.join(' ');
  if (errores.length) return;
  const boton = form.querySelector('button');
  boton.disabled = true;
  try {
    await api('/vuelos' + (editando ? '/' + editando : ''), { method: editando ? 'PUT' : 'POST', body: JSON.stringify(d) });
    $('#dialogo').close();
    mensaje('Vuelo guardado');
    cargar();
  } catch (e) {
    $('#errores').textContent = [e.message, ...Object.entries(e.detalles || {}).map(([k, v]) => `${k}: ${v}`)].join('. ');
  } finally {
    boton.disabled = false;
  }
};

$('#filas').onclick = async ev => {
  const { editar, borrar } = ev.target.dataset;
  if (editar) abrir(vuelos.find(v => v.id == editar));
  if (borrar && confirm(`¿Eliminar el vuelo ${vuelos.find(v => v.id == borrar).numero_vuelo}?`)) {
    try {
      await api('/vuelos/' + borrar, { method: 'DELETE' });
      mensaje('Vuelo eliminado');
      cargar();
    } catch (e) { mensaje(e.message, 'error'); }
  }
};

for (const select of document.querySelectorAll('select[name=estado]'))
  for (const [valor, texto] of Object.entries(ESTADOS)) select.add(new Option(texto, valor));

filtros.onsubmit = ev => { ev.preventDefault(); pagina = 1; mensaje(''); cargar(); };
filtros.onreset = () => setTimeout(() => { pagina = 1; cargar(); });
$('#nuevo').onclick = () => abrir();
$('#cerrar').onclick = () => $('#dialogo').close();
$('#ant').onclick = () => { pagina--; cargar(); };
$('#sig').onclick = () => { pagina++; cargar(); };
cargar();
