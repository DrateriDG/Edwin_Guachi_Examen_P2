SET NAMES utf8mb4;
CREATE DATABASE IF NOT EXISTS vuelos_db CHARACTER SET utf8mb4;
USE vuelos_db;

CREATE TABLE IF NOT EXISTS vuelos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  numero_vuelo VARCHAR(6) NOT NULL UNIQUE,
  aerolinea VARCHAR(60) NOT NULL,
  origen CHAR(3) NOT NULL,
  destino CHAR(3) NOT NULL,
  fecha_salida DATETIME NOT NULL,
  fecha_llegada DATETIME NOT NULL,
  estado ENUM('programado','en_vuelo','aterrizado','cancelado') NOT NULL DEFAULT 'programado',
  capacidad INT NOT NULL,
  precio_base DECIMAL(10,2) NOT NULL,
  creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (origen <> destino),
  CHECK (fecha_llegada > fecha_salida),
  CHECK (capacidad > 0),
  CHECK (precio_base >= 0)
);

INSERT INTO vuelos (numero_vuelo,aerolinea,origen,destino,fecha_salida,fecha_llegada,estado,capacidad,precio_base) VALUES
('LA1401','LATAM','UIO','GYE','2026-12-18 07:00','2026-12-18 07:50','aterrizado',174,65.00),
('AV1632','Avianca','UIO','BOG','2026-12-19 09:15','2026-12-19 10:50','aterrizado',180,140.50),
('EQ2201','Equair','GYE','CUE','2026-12-20 11:00','2026-12-20 11:40','cancelado',70,55.00),
('CM0210','Copa Airlines','UIO','PTY','2026-12-21 06:30','2026-12-21 08:30','en_vuelo',160,230.00),
('LA1415','LATAM','GYE','UIO','2026-12-22 13:00','2026-12-22 13:50','programado',174,68.00),
('AV1680','Avianca','GYE','BOG','2026-12-22 16:20','2026-12-22 18:10','programado',150,155.00),
('LA1500','LATAM','UIO','GPS','2026-12-23 08:00','2026-12-23 11:10','programado',168,190.00),
('AA0932','American Airlines','UIO','MIA','2026-12-23 23:45','2026-12-24 04:00','programado',190,410.00),
('IB6454','Iberia','UIO','MAD','2026-12-24 18:00','2026-12-25 10:30','programado',290,780.00),
('CM0158','Copa Airlines','PTY','GYE','2026-12-26 10:05','2026-12-26 12:15','programado',160,215.75);
