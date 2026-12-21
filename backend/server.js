const express = require('express');
const cors = require('cors');
const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

const ESTADOS = ['programado', 'en_vuelo', 'aterrizado', 'cancelado'];
const CAMPOS = ['numero_vuelo', 'aerolinea', 'origen', 'destino', 'fecha_salida',
  'fecha_llegada', 'estado', 'capacidad', 'precio_base'];

class ApiError extends Error {
  constructor(status, message, detalles) {
    super(message);
    this.status = status;
    this.detalles = detalles;
  }
}
const ruta = fn => (req, res, next) => fn(req, res).catch(next);

// Devuelve "AAAA-MM-DD HH:MM:SS" o null si la fecha no existe
function fecha(v) {
  const m = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)(:\d\d)?$/.exec(v || '');
  if (!m) return null;
  const iso = `${m[1]}T${m[2]}${m[3] || ':00'}`;
  const d = new Date(iso + 'Z');
  return !isNaN(d) && d.toISOString().startsWith(iso) ? iso.replace('T', ' ') : null;
}

function validar(body = {}) {
  const texto = k => (typeof body[k] === 'string' ? body[k].trim() : '');
  const v = {
    numero_vuelo: texto('numero_vuelo').toUpperCase(),
    aerolinea: texto('aerolinea'),
    origen: texto('origen').toUpperCase(),
    destino: texto('destino').toUpperCase(),
    fecha_salida: fecha(body.fecha_salida),
    fecha_llegada: fecha(body.fecha_llegada),
    estado: body.estado || 'programado',
    capacidad: Number(body.capacidad),
    precio_base: body.precio_base === '' || body.precio_base == null ? NaN : Number(body.precio_base),
  };
  const e = {};
  if (!/^[A-Z]{2}\d{4}$/.test(v.numero_vuelo)) e.numero_vuelo = 'Formato AA1234';
  if (!v.aerolinea || v.aerolinea.length > 60) e.aerolinea = 'Obligatoria, máximo 60 caracteres';
  if (!/^[A-Z]{3}$/.test(v.origen)) e.origen = 'Código IATA de 3 letras';
  if (!/^[A-Z]{3}$/.test(v.destino)) e.destino = 'Código IATA de 3 letras';
  else if (v.origen === v.destino) e.destino = 'Debe ser distinto del origen';
  if (!v.fecha_salida) e.fecha_salida = 'Fecha y hora obligatoria';
  if (!v.fecha_llegada) e.fecha_llegada = 'Fecha y hora obligatoria';
  else if (v.fecha_salida && v.fecha_llegada <= v.fecha_salida) e.fecha_llegada = 'Debe ser posterior a la salida';
  if (!ESTADOS.includes(v.estado)) e.estado = 'Estado no válido';
  if (!Number.isInteger(v.capacidad) || v.capacidad <= 0 || v.capacidad > 2147483647) e.capacidad = 'Entero mayor que cero';
  if (!(v.precio_base >= 0 && v.precio_base <= 99999999.99)) e.precio_base = 'Número entre 0 y 99999999.99';
  if (Object.keys(e).length) throw new ApiError(400, 'Datos no válidos', e);
  return v;
}

async function buscar(id) {
  const [filas] = await pool.query('SELECT * FROM vuelos WHERE id = ?', [id]);
  if (!filas.length) throw new ApiError(404, 'Vuelo no encontrado');
  return filas[0];
}

app.get('/api/vuelos', ruta(async (req, res) => {
  const { origen, destino, estado, desde, hasta } = req.query;
  const where = [], params = [];
  const filtro = (valor, sql) => { if (valor) { where.push(sql); params.push(valor); } };
  filtro(origen, 'origen = ?');
  filtro(destino, 'destino = ?');
  filtro(estado, 'estado = ?');
  filtro(desde, 'fecha_salida >= ?');
  filtro(hasta, 'fecha_salida < DATE_ADD(?, INTERVAL 1 DAY)');
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 8, 1), 100);
  const cond = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const [[{ total }]] = await pool.query(`SELECT COUNT(*) total FROM vuelos ${cond}`, params);
  const [data] = await pool.query(
    `SELECT * FROM vuelos ${cond} ORDER BY fecha_salida, id LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]);
  res.json({ data, total, page, pages: Math.max(Math.ceil(total / limit), 1) });
}));

app.get('/api/vuelos/:id', ruta(async (req, res) => res.json(await buscar(req.params.id))));

app.post('/api/vuelos', ruta(async (req, res) => {
  const v = validar(req.body);
  const [r] = await pool.query(`INSERT INTO vuelos (${CAMPOS}) VALUES (?)`, [CAMPOS.map(c => v[c])]);
  res.status(201).json(await buscar(r.insertId));
}));

app.put('/api/vuelos/:id', ruta(async (req, res) => {
  await buscar(req.params.id);
  await pool.query('UPDATE vuelos SET ? WHERE id = ?', [validar(req.body), req.params.id]);
  res.json(await buscar(req.params.id));
}));

app.delete('/api/vuelos/:id', ruta(async (req, res) => {
  await buscar(req.params.id);
  await pool.query('DELETE FROM vuelos WHERE id = ?', [req.params.id]);
  res.status(204).end();
}));

app.get('/api/estadisticas', ruta(async (req, res) => {
  const [[resumen]] = await pool.query(
    `SELECT COUNT(*) total_vuelos, COALESCE(SUM(capacidad),0) capacidad_total,
     COALESCE(ROUND(AVG(precio_base),2),0) precio_promedio FROM vuelos`);
  const [por_estado] = await pool.query('SELECT estado, COUNT(*) total FROM vuelos GROUP BY estado');
  const [por_aerolinea] = await pool.query(
    'SELECT aerolinea, COUNT(*) total FROM vuelos GROUP BY aerolinea ORDER BY total DESC');
  res.json({ ...resumen, por_estado, por_aerolinea });
}));

app.use((req, res, next) => next(new ApiError(404, 'Ruta no encontrada')));
app.use((err, req, res, next) => {
  if (err.code === 'ER_DUP_ENTRY') err = new ApiError(409, 'Ese número de vuelo ya existe', { numero_vuelo: 'Ya está registrado' });
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Error interno del servidor' : err.message, detalles: err.detalles });
});

app.listen(process.env.PORT || 3000, () => console.log('API en http://localhost:' + (process.env.PORT || 3000)));
