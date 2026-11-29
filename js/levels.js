/* Chispa y Marea — niveles.
   Cada nivel se construye con un pequeño "pincel" sobre una cuadrícula de 32 x 22 celdas.
   Leyenda del mapa: # muro · I hielo · L lava · W agua · G ácido · 1 Chispa · 2 Marea
   r gema roja · b gema azul · F puerta de Chispa · M puerta de Marea */
(function (root) {
  'use strict';
  function lvl(meta, fn) {
    const grid = [];
    for (let r = 0; r < 22; r++) grid.push(new Array(32).fill('.'));
    const ents = [];
    const b = {
      fill(c1, r1, c2, r2, ch) { ch = ch || '#'; for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) grid[r][c] = ch; return b; },
      put(c, r, ch) { grid[r][c] = ch || '#'; return b; },
      border() { b.fill(0, 0, 31, 0); b.fill(0, 21, 31, 21); b.fill(0, 0, 0, 21); b.fill(31, 0, 31, 21); return b; },
      floor() { b.fill(0, 20, 31, 21); return b; },
      chispa(c, r) { return b.put(c, r, '1'); },
      marea(c, r) { return b.put(c, r, '2'); },
      red(c, r) { return b.put(c, r, 'r'); },
      blue(c, r) { return b.put(c, r, 'b'); },
      doorF(c, r) { return b.put(c, r, 'F'); },
      doorM(c, r) { return b.put(c, r, 'M'); },
      e(o) { ents.push(o); return b; }
    };
    b.border();
    fn(b);
    return Object.assign({}, meta, { map: grid.map(r => r.join('')), ents });
  }

  const LEVELS = [];

  // ===================================================== TEMPLO DEL BOSQUE
  LEVELS.push(lvl({ temple: 0, name: 'Primeros pasos', par: 35,
    hint: 'Chispa cruza la lava, Marea cruza el agua. El ácido verde los derrite a los dos.' }, b => {
    b.floor();
    b.fill(7, 20, 8, 20, 'W').fill(11, 20, 12, 20, 'L').fill(15, 20, 16, 20, 'G');
    b.blue(7, 19).red(11, 19);
    b.fill(23, 18, 30, 19).fill(26, 16, 30, 17);
    b.fill(1, 14, 24, 14);
    b.fill(7, 14, 8, 14, 'G').fill(11, 14, 14, 14, 'W').fill(18, 14, 21, 14, 'L');
    b.put(16, 13).put(23, 13);
    b.fill(11, 11, 14, 11).fill(18, 11, 21, 11);
    b.red(12, 10).blue(19, 10).blue(12, 13).red(19, 13);
    b.doorM(2, 13).doorF(4, 13);
    b.marea(2, 19).chispa(4, 19);
  }));

  LEVELS.push(lvl({ temple: 0, name: 'El ascensor', par: 50,
    hint: 'Los botones solo funcionan mientras alguien los pisa. Pisa uno para bajar el ascensor.' }, b => {
    b.floor();
    b.fill(29, 1, 30, 19);
    b.fill(1, 12, 24, 12);
    b.fill(8, 20, 9, 20, 'W').fill(12, 20, 13, 20, 'L');
    b.blue(8, 19).red(12, 19);
    b.fill(6, 12, 7, 12, 'W').fill(10, 12, 11, 12, 'L').fill(15, 12, 16, 12, 'G');
    b.blue(6, 11).red(10, 11).red(15, 9).blue(16, 9);
    b.e({ type: 'plat', x: 25, y: 12, w: 4, h: 1, to: [0, 7], on: ['b1', 'b2'], speed: 2 });
    b.e({ type: 'button', id: 'b1', x: 20, y: 19 });
    b.e({ type: 'button', id: 'b2', x: 22, y: 11 });
    b.doorM(2, 11).doorF(4, 11);
    b.marea(2, 19).chispa(4, 19);
  }));

  LEVELS.push(lvl({ temple: 0, name: 'Palancas', par: 55,
    hint: 'Las palancas se quedan como las dejas: camina sobre ellas hacia un lado u otro.' }, b => {
    b.floor();
    b.fill(1, 13, 25, 13);
    b.fill(29, 1, 30, 19);
    b.fill(10, 14, 10, 16);
    b.e({ type: 'plat', x: 10, y: 17, w: 1, h: 3, to: [0, -3], on: 'l1', speed: 3 });
    b.e({ type: 'lever', id: 'l1', x: 7, y: 19 });
    b.fill(14, 20, 15, 20, 'W').fill(19, 20, 20, 20, 'L');
    b.blue(14, 19).red(19, 19);
    b.e({ type: 'lever', id: 'l2', x: 23, y: 19 });
    b.e({ type: 'lever', id: 'l3', x: 23, y: 12 });
    b.e({ type: 'plat', x: 26, y: 19, w: 3, h: 1, to: [0, -6], on: ['l2', 'l3'], logic: 'xor', speed: 2 });
    b.fill(9, 13, 10, 13, 'G').fill(13, 13, 14, 13, 'L').fill(18, 13, 19, 13, 'W');
    b.red(13, 12).blue(18, 12).red(9, 10).blue(10, 10);
    b.doorM(2, 12).doorF(4, 12);
    b.marea(2, 19).chispa(4, 19);
  }));

  LEVELS.push(lvl({ temple: 0, name: 'La caja', par: 45,
    hint: 'Empuja las cajas: sirven para pisar botones y como escalón.' }, b => {
    b.floor();
    b.fill(1, 13, 27, 13);
    b.fill(15, 14, 15, 16);
    b.e({ type: 'plat', x: 15, y: 17, w: 1, h: 3, to: [0, -3], on: 'b1', speed: 3 });
    b.e({ type: 'button', id: 'b1', x: 12, y: 19 });
    b.e({ type: 'box', x: 8, y: 19 });
    b.fill(26, 17, 30, 19);
    b.fill(29, 15, 30, 16);
    b.e({ type: 'box', x: 20, y: 19 });
    b.fill(10, 13, 11, 13, 'W').fill(14, 13, 15, 13, 'L').fill(20, 13, 21, 13, 'G');
    b.blue(10, 12).red(14, 12).red(20, 10).blue(21, 10);
    b.red(27, 16).blue(29, 14);
    b.doorM(2, 12).doorF(4, 12);
    b.marea(2, 19).chispa(4, 19);
  }));

  // ===================================================== TEMPLO DE LA LUZ
  LEVELS.push(lvl({ temple: 1, name: 'El primer rayo', par: 40,
    hint: 'Cada uno debe llegar a su palanca. Los espejos guían el rayo hasta el sensor, que abre la compuerta.' }, b => {
    b.floor();
    b.fill(4, 20, 7, 20, 'L').fill(24, 20, 27, 20, 'W');
    b.e({ type: 'lever', id: 'm1', x: 2, y: 19 });
    b.e({ type: 'lever', id: 'm2', x: 29, y: 19, start: true });
    b.fill(13, 18, 18, 19);
    b.fill(20, 16, 30, 16);
    b.fill(25, 1, 25, 12);
    b.put(21, 15);
    b.e({ type: 'sensor', id: 's1', x: 21, y: 14 });
    b.e({ type: 'plat', x: 25, y: 13, w: 1, h: 3, to: [0, -3], on: 's1', speed: 3 });
    b.e({ type: 'light', x: 1, y: 6, dir: 'R' });
    b.e({ type: 'mirror', x: 12, y: 6, states: ['/', '\\'], on: 'm1' });
    b.e({ type: 'mirror', x: 12, y: 14, states: ['/', '\\'], on: 'm2', invert: true });
    b.red(5, 19).blue(25, 19).red(16, 17).blue(14, 17).red(23, 15).blue(28, 12);
    b.doorM(27, 15).doorF(29, 15);
    b.marea(9, 19).chispa(10, 19);
  }));

  LEVELS.push(lvl({ temple: 1, name: 'Sostén el rayo', par: 45,
    hint: 'Mientras alguien pise el botón, el espejo desvía la luz. Busquen algo que lo pise por ustedes.' }, b => {
    b.floor();
    b.fill(1, 14, 26, 14);
    b.fill(26, 18, 30, 19).fill(28, 16, 30, 17);
    b.fill(12, 15, 12, 16);
    b.e({ type: 'plat', x: 12, y: 17, w: 1, h: 3, to: [0, -3], on: 's1', speed: 3 });
    b.e({ type: 'button', id: 'b1', x: 4, y: 19 });
    b.e({ type: 'button', id: 'b2', x: 14, y: 19 });
    b.e({ type: 'box', x: 18, y: 19 });
    b.e({ type: 'light', x: 30, y: 5, dir: 'L' });
    b.e({ type: 'mirror', x: 6, y: 5, states: ['\\', '/'], on: ['b1', 'b2'] });
    b.e({ type: 'mirror', x: 6, y: 10, states: ['/', '/'] });
    b.e({ type: 'sensor', id: 's1', x: 1, y: 10 });
    b.fill(9, 14, 10, 14, 'G').fill(14, 14, 15, 14, 'L').fill(19, 14, 20, 14, 'W');
    b.red(14, 13).blue(19, 13).red(9, 11).blue(10, 11).red(20, 17).blue(23, 17);
    b.doorM(3, 13).doorF(5, 13);
    b.marea(2, 19).chispa(8, 19);
  }));

  LEVELS.push(lvl({ temple: 1, name: 'Caja de sombra', par: 40,
    hint: 'Mientras el sensor reciba luz, la compuerta seguirá cerrada. Hagan sombra.' }, b => {
    b.floor();
    b.e({ type: 'light', x: 1, y: 14, dir: 'R' });
    b.e({ type: 'sensor', id: 's1', x: 21, y: 14 });
    b.fill(22, 1, 22, 16);
    b.e({ type: 'plat', x: 22, y: 17, w: 1, h: 3, to: [0, -3], on: 's1', invert: true, speed: 3 });
    b.fill(2, 13, 7, 13);
    b.e({ type: 'box', x: 4, y: 12 });
    b.fill(8, 15, 12, 15);
    b.fill(13, 17, 13, 19).fill(14, 18, 14, 19);
    b.fill(18, 20, 19, 20, 'L').fill(20, 20, 21, 20, 'W');
    b.red(18, 19).blue(20, 19).red(2, 12).blue(6, 12).red(11, 14).blue(10, 14);
    b.doorM(26, 19).doorF(28, 19);
    b.marea(16, 19).chispa(17, 19);
  }));

  LEVELS.push(lvl({ temple: 1, name: 'Laberinto de espejos', par: 75,
    hint: 'Dos palancas guían el rayo hasta la compuerta. El ascensor sube mientras alguien pisa un botón.' }, b => {
    b.floor();
    b.fill(4, 20, 7, 20, 'L').fill(22, 20, 25, 20, 'W');
    b.e({ type: 'lever', id: 'l1', x: 2, y: 19 });
    b.e({ type: 'lever', id: 'l2', x: 28, y: 19, start: true });
    b.fill(1, 13, 17, 13).fill(20, 13, 30, 13);
    b.e({ type: 'plat', x: 18, y: 19, w: 2, h: 1, to: [0, -6], on: ['b1', 'b2'], speed: 2 });
    b.e({ type: 'button', id: 'b1', x: 15, y: 19 });
    b.e({ type: 'button', id: 'b2', x: 22, y: 12 });
    b.e({ type: 'light', x: 1, y: 7, dir: 'R' });
    b.e({ type: 'mirror', x: 9, y: 7, states: ['/', '\\'], on: 'l1' });
    b.e({ type: 'mirror', x: 9, y: 11, states: ['/', '\\'], on: 'l2', invert: true });
    b.e({ type: 'sensor', id: 's1', x: 24, y: 11 });
    b.fill(26, 1, 26, 9);
    b.e({ type: 'plat', x: 26, y: 10, w: 1, h: 3, to: [0, -3], on: 's1', speed: 3 });
    b.fill(11, 13, 12, 13, 'G');
    b.red(5, 19).blue(23, 19).red(3, 12).blue(5, 12).blue(23, 9).red(25, 9);
    b.doorM(28, 12).doorF(30, 12);
    b.marea(13, 19).chispa(16, 19);
  }));

  // ===================================================== TEMPLO DE HIELO Y CRISTAL
  LEVELS.push(lvl({ temple: 2, name: 'Pista de hielo', par: 75,
    hint: 'En el hielo Chispa acelera y Marea va lenta. Chispa: toma impulso para saltar el foso.' }, b => {
    b.floor();
    b.fill(1, 18, 14, 19).fill(1, 18, 14, 18, 'I');
    b.fill(15, 20, 19, 20, 'G');
    b.e({ type: 'lever', id: 'l1', x: 21, y: 19 });
    b.e({ type: 'plat', x: 15, y: 21, w: 5, h: 1, to: [0, -3], on: 'l1', speed: 2 });
    b.fill(23, 18, 30, 19).fill(25, 16, 30, 17).fill(27, 14, 30, 15).fill(29, 12, 30, 13);
    b.fill(1, 11, 27, 11);
    b.fill(19, 11, 27, 11, 'I');
    b.fill(15, 11, 18, 11, 'W').fill(8, 11, 11, 11, 'L').fill(5, 11, 6, 11, 'G');
    b.put(20, 10).fill(15, 8, 18, 8);
    b.put(13, 10).fill(8, 8, 11, 8);
    b.blue(8, 17).red(10, 17).red(17, 15).blue(21, 16);
    b.blue(16, 10).red(9, 10).red(16, 7).blue(9, 7);
    b.doorM(2, 10).doorF(3, 10);
    b.marea(2, 17).chispa(4, 17);
  }));

  LEVELS.push(lvl({ temple: 2, name: 'Lago congelado', par: 55,
    hint: 'La luz congela el agua: Chispa puede caminar sobre el hielo… mientras dure.' }, b => {
    b.floor();
    b.fill(8, 20, 15, 20, 'W');
    b.fill(16, 20, 30, 20, 'I');
    b.e({ type: 'freeze', x: 8, y: 20, w: 8, on: 's1' });
    b.e({ type: 'lever', id: 'l1', x: 22, y: 19 });
    b.e({ type: 'light', x: 30, y: 3, dir: 'L' });
    b.e({ type: 'mirror', x: 20, y: 3, states: ['\\', '/'], on: 'l1' });
    b.e({ type: 'sensor', id: 's1', x: 20, y: 13 });
    b.fill(26, 18, 30, 19).fill(28, 16, 30, 17);
    b.fill(1, 14, 26, 14);
    b.fill(17, 14, 25, 14, 'I');
    b.fill(8, 14, 13, 14, 'W');
    b.e({ type: 'freeze', x: 8, y: 14, w: 6, on: 's2' });
    b.e({ type: 'button', id: 'b1', x: 15, y: 13 });
    b.e({ type: 'light', x: 1, y: 9, dir: 'R' });
    b.e({ type: 'mirror', x: 16, y: 9, states: ['/', '\\'], on: 'b1' });
    b.e({ type: 'sensor', id: 's2', x: 16, y: 13 });
    b.blue(11, 19).red(12, 17).blue(11, 13).red(5, 11).blue(22, 10).red(24, 13);
    b.doorM(2, 13).doorF(4, 13);
    b.marea(2, 19).chispa(3, 19);
  }));

  LEVELS.push(lvl({ temple: 2, name: 'Portales', par: 25,
    hint: 'Los portales unen los dos lados del templo. Cada uno debe llegar a la puerta del otro lado.' }, b => {
    b.floor();
    b.fill(15, 1, 16, 19);
    b.fill(1, 20, 14, 20, 'I').fill(2, 20, 3, 20, 'W');
    b.fill(10, 1, 10, 16);
    b.e({ type: 'plat', x: 10, y: 17, w: 1, h: 3, to: [0, -3], on: 'bA', speed: 3 });
    b.fill(21, 1, 21, 16);
    b.e({ type: 'plat', x: 21, y: 17, w: 1, h: 3, to: [0, -3], on: 'bB', speed: 3 });
    b.e({ type: 'portal', id: 'A1', pair: 'A2', x: 12, y: 19, color: '#c58cff' });
    b.e({ type: 'portal', id: 'A2', pair: 'A1', x: 30, y: 19, color: '#c58cff' });
    b.e({ type: 'portal', id: 'B2', pair: 'B1', x: 19, y: 19, color: '#4fe3d0' });
    b.e({ type: 'portal', id: 'B1', pair: 'B2', x: 4, y: 19, color: '#4fe3d0' });
    b.e({ type: 'button', id: 'bA', x: 24, y: 19 });
    b.e({ type: 'button', id: 'bB', x: 25, y: 19 });
    b.fill(27, 20, 28, 20, 'L');
    b.red(8, 16).red(11, 16).red(27, 19).blue(2, 19).blue(23, 16).blue(20, 16);
    b.doorM(1, 19).doorF(26, 19);
    b.chispa(7, 19).marea(22, 19);
  }));

  LEVELS.push(lvl({ temple: 2, name: 'Cristal y caja', par: 45,
    hint: 'Las cajas también viajan por los portales. Pero recojan primero lo que hay del otro lado.' }, b => {
    b.floor();
    b.fill(23, 7, 30, 7).fill(23, 1, 23, 6);
    b.fill(25, 8, 25, 16);
    b.e({ type: 'portal', id: 'P1', pair: 'P2', x: 2, y: 19, color: '#c58cff' });
    b.e({ type: 'portal', id: 'P2', pair: 'P1', x: 28, y: 6, color: '#c58cff' });
    b.e({ type: 'button', id: 'bS', x: 28, y: 6 });
    b.e({ type: 'plat', x: 25, y: 17, w: 1, h: 3, to: [0, -3], on: 'bS', speed: 3 });
    b.e({ type: 'box', x: 6, y: 19 });
    b.fill(15, 20, 18, 20, 'I').fill(19, 20, 20, 20, 'W').fill(22, 20, 23, 20, 'L');
    b.red(25, 6).blue(26, 6).red(17, 16).blue(19, 19).red(22, 19).blue(4, 16);
    b.doorM(27, 19).doorF(29, 19);
    b.marea(9, 19).chispa(11, 19);
  }));

  // ===================================================== TEMPLO DEL VIENTO Y LOS ELEMENTOS
  LEVELS.push(lvl({ temple: 3, name: 'Corrientes de aire', par: 35,
    hint: 'Los ventiladores te elevan. Muévete hacia un lado cuando llegues arriba.' }, b => {
    b.floor();
    b.fill(9, 20, 10, 20, 'L').fill(13, 20, 14, 20, 'W');
    b.e({ type: 'fan', x: 17, y: 19, w: 2, h: 9 });
    b.fill(19, 11, 30, 11);
    b.fill(22, 11, 23, 11, 'G');
    b.e({ type: 'fan', x: 28, y: 10, w: 2, h: 6 });
    b.fill(1, 5, 26, 5);
    b.fill(18, 5, 19, 5, 'L').fill(13, 5, 14, 5, 'W').fill(8, 5, 9, 5, 'G');
    b.red(9, 19).blue(13, 19).red(17, 13).blue(18, 14).red(24, 8).blue(28, 7).red(18, 4).blue(13, 4);
    b.doorM(2, 4).doorF(4, 4);
    b.marea(2, 19).chispa(3, 19);
  }));

  LEVELS.push(lvl({ temple: 3, name: 'Viento a turnos', par: 50,
    hint: 'Un ventilador se enciende con el botón o la palanca; el otro sopla a ratos. Esperen su momento.' }, b => {
    b.floor();
    b.e({ type: 'button', id: 'b1', x: 6, y: 19 });
    b.e({ type: 'fan', x: 10, y: 19, w: 2, h: 9, on: ['b1', 'l1'] });
    b.fill(12, 11, 30, 11);
    b.e({ type: 'lever', id: 'l1', x: 14, y: 10 });
    b.put(16, 10).fill(18, 8, 21, 8);
    b.fill(18, 11, 21, 11, 'L').fill(23, 11, 24, 11, 'W');
    b.e({ type: 'fan', x: 27, y: 10, w: 2, h: 6, cycle: [150, 150] });
    b.fill(1, 5, 25, 5);
    b.fill(15, 5, 16, 5, 'G').fill(10, 5, 11, 5, 'L').fill(7, 5, 8, 5, 'W');
    b.red(19, 10).blue(20, 7).blue(23, 10).red(27, 7).red(10, 4).blue(7, 4).red(15, 2).blue(16, 2);
    b.doorM(2, 4).doorF(4, 4);
    b.marea(2, 19).chispa(4, 19);
  }));

  LEVELS.push(lvl({ temple: 3, name: 'Templo de los elementos', par: 65,
    hint: 'La luz enciende el ventilador. Arriba, una caja abre el camino a las puertas.' }, b => {
    b.floor();
    b.fill(4, 20, 7, 20, 'L').fill(24, 20, 27, 20, 'W');
    b.e({ type: 'lever', id: 'l1', x: 2, y: 19 });
    b.e({ type: 'lever', id: 'l2', x: 29, y: 19, start: true });
    b.e({ type: 'light', x: 1, y: 10, dir: 'R' });
    b.e({ type: 'mirror', x: 9, y: 10, states: ['/', '\\'], on: 'l1' });
    b.e({ type: 'mirror', x: 9, y: 14, states: ['/', '\\'], on: 'l2', invert: true });
    b.e({ type: 'sensor', id: 's1', x: 22, y: 14 });
    b.e({ type: 'fan', x: 15, y: 19, w: 2, h: 12, on: 's1' });
    b.fill(1, 8, 14, 8).fill(17, 8, 30, 8);
    b.fill(17, 8, 30, 8, 'I');
    b.e({ type: 'box', x: 20, y: 7 });
    b.e({ type: 'button', id: 'b1', x: 25, y: 7 });
    b.fill(10, 1, 10, 4);
    b.e({ type: 'plat', x: 10, y: 5, w: 1, h: 3, to: [0, -3], on: 'b1', speed: 3 });
    b.fill(12, 8, 13, 8, 'L').fill(6, 8, 7, 8, 'W');
    b.red(5, 19).blue(25, 19).red(15, 11).blue(16, 11).red(28, 6).blue(29, 6).red(12, 7).blue(6, 7);
    b.doorM(2, 7).doorF(4, 7);
    b.marea(14, 19).chispa(17, 19);
  }));

  LEVELS.push(lvl({ temple: 3, name: 'La gran prueba', par: 70,
    hint: 'Todo lo aprendido: luz, viento, hielo, portales, cajas y botones. ¡Trabajen juntos!' }, b => {
    b.floor();
    b.fill(1, 8, 30, 8);
    b.fill(11, 8, 12, 8, '.').fill(23, 8, 25, 8, '.');
    b.fill(15, 9, 16, 19);
    // sala izquierda (Chispa): hielo, caja, portal, ventilador
    b.fill(1, 20, 14, 20, 'I');
    b.e({ type: 'box', x: 5, y: 19 });
    b.e({ type: 'portal', id: 'A1', pair: 'A2', x: 8, y: 19, color: '#c58cff' });
    b.e({ type: 'fan', x: 11, y: 19, w: 2, h: 12, on: 's1' });
    // sala derecha (Marea): palanca, rayo, agua, ascensor
    b.e({ type: 'lever', id: 'l1', x: 19, y: 19, start: true });
    b.e({ type: 'light', x: 30, y: 12, dir: 'L' });
    b.e({ type: 'mirror', x: 18, y: 12, states: ['\\', '/'], on: 'l1', invert: true });
    b.e({ type: 'sensor', id: 's1', x: 18, y: 15 });
    b.fill(21, 20, 22, 20, 'W');
    b.e({ type: 'plat', x: 23, y: 19, w: 3, h: 1, to: [0, -11], on: 'b1', speed: 2.5 });
    // piso superior
    b.e({ type: 'button', id: 'b1', x: 17, y: 7 });
    b.fill(18, 8, 22, 8, 'I');
    b.fill(26, 4, 30, 4).fill(26, 5, 26, 6);
    b.e({ type: 'portal', id: 'A2', pair: 'A1', x: 28, y: 7, color: '#c58cff' });
    b.e({ type: 'button', id: 'b2', x: 28, y: 7 });
    b.fill(9, 1, 9, 4);
    b.e({ type: 'plat', x: 9, y: 5, w: 1, h: 3, to: [0, -3], on: 'b2', speed: 3 });
    b.fill(6, 8, 7, 8, 'W');
    b.red(4, 16).red(11, 12).red(19, 6).red(30, 7).blue(21, 19).blue(27, 16).blue(6, 7).blue(22, 6);
    b.doorM(2, 7).doorF(4, 7);
    b.chispa(2, 19).marea(29, 19);
  }));

  // ===================================================== HISTORIA (texto original)
  const STORY = {
    0: { kicker: 'Prólogo', title: 'La Llama y la Marea', lines: [
      'Hace mil años, cuatro templos custodiaban el Corazón Elemental: la piedra viva que mantenía en equilibrio el fuego y el agua del mundo.',
      'Una noche sin luna, el Corazón se quebró en cientos de gemas que se perdieron en el Bosque, la Luz, el Hielo y el Viento. Desde entonces los volcanes se apagan, los mares hierven y el mundo se deshace en silencio.',
      'Entre las ruinas despertaron dos guardianes. Chispa, la última brasa de la Forja Eterna. Marea, la gota más antigua de la Fuente Primigenia.',
      'Son opuestos: lo que a uno le da vida, al otro lo destruye. Ninguno puede cruzar los templos solo.',
      'Su misión: recuperar las gemas, abrir cada puerta y llegar JUNTOS hasta el final. Si uno cae, los dos vuelven a empezar.'
    ], motto: 'El fuego abre el camino. El agua lo protege. Juntos, son imparables.' },
    4: { kicker: 'Segundo templo', title: 'El Templo de la Luz', lines: [
      'Aquí ninguna puerta cede a la fuerza. Los antiguos sellaron cada paso con haces de luz pura.',
      'Giren los espejos, guíen los rayos hasta los sensores… y recuerden que a veces una sombra abre más caminos que la luz.'
    ], motto: 'La luz es la llave.' },
    8: { kicker: 'Tercer templo', title: 'El Templo de Hielo y Cristal', lines: [
      'El frío lo cubre todo. Chispa resbala veloz sobre el hielo; Marea avanza con cuidado.',
      'La luz puede convertir el agua en piedra, y los portales de cristal doblan el espacio: lo que entra por uno, sale por su gemelo.'
    ], motto: 'Lo que separa el espacio, lo une el cristal.' },
    12: { kicker: 'Último templo', title: 'El Templo del Viento y los Elementos', lines: [
      'En la cima del mundo, el viento sostiene a quien sabe esperar su momento.',
      'Más allá aguarda la Gran Prueba: luz, hielo, portales y viento, todo a la vez. Es aquí donde el Corazón Elemental espera volver a latir.'
    ], motto: 'Un último esfuerzo. Juntos.' }
  };
  const EPILOGUE = 'Con la última gema en su lugar, el Corazón Elemental vuelve a latir. Los volcanes despiertan, los mares se calman, y una llama y una ola miran juntas el amanecer. Nadie lo habría logrado solo.';

  const TEMPLES = [
    { name: 'Templo del Bosque', short: 'Bosque', theme: 'forest' },
    { name: 'Templo de la Luz', short: 'Luz', theme: 'light' },
    { name: 'Templo de Hielo y Cristal', short: 'Hielo y Cristal', theme: 'ice' },
    { name: 'Templo del Viento y los Elementos', short: 'Viento', theme: 'wind' }
  ];

  const out = { LEVELS, TEMPLES, STORY, EPILOGUE };
  if (typeof module !== 'undefined' && module.exports) module.exports = out;
  else { root.LEVELS = LEVELS; root.TEMPLES = TEMPLES; root.STORY = STORY; root.EPILOGUE = EPILOGUE; }
})(typeof window !== 'undefined' ? window : globalThis);
