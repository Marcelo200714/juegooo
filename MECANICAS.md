# Chispa y Marea: análisis de mecánicas y lógica de cada nivel

Este juego es una obra propia, inspirada en el género de plataformas cooperativas de "fuego y agua" que se juega en portales como Friv. No reutiliza personajes, arte, nombres ni niveles de ningún juego existente. Se estudiaron las **reglas de juego** (qué hace cada elemento) y se reconstruyeron desde cero con código, personajes y niveles originales.

---

## 1. Reglas base (análisis del género)

| Regla | Cómo funciona en Chispa y Marea |
|---|---|
| Dos personajes a la vez | **Chispa** (fuego): ← → mover, ↑ saltar. **Marea** (agua): A D mover, W saltar. En celular hay dos mandos táctiles. |
| Charcos elementales | Lava: Chispa la cruza y Marea muere. Agua: Marea la cruza y Chispa muere. Ácido verde: mata a los dos. Los charcos están 10 px hundidos en el suelo. |
| Gemas | Rojas solo para Chispa, azules solo para Marea. |
| Puertas | Cada uno tiene su puerta. El nivel termina cuando **los dos** están frente a la suya al mismo tiempo (~0,4 s). |
| Muerte | Si cualquiera muere, el nivel se reinicia (con aviso de la causa). |
| Rango | **A** = todas las gemas y tiempo ≤ objetivo · **B** = solo una de las dos condiciones · **C** = ninguna. |

### Elementos interactivos

| Elemento | Comportamiento |
|---|---|
| **Botón** | Activo solo mientras un personaje o una caja lo pisa. |
| **Palanca** | Se queda en la posición en que la dejas. Caminar sobre ella hacia la derecha la pone en "derecha" y hacia la izquierda en "izquierda". |
| **Plataforma / compuerta** | Se desliza entre la posición A y la B según sus interruptores. Lógica O (cualquiera), Y (todos) o XOR (combinación). Puede estar invertida. Lleva encima a quien está parado sobre ella y nunca aplasta: si alguien estorba, se detiene. |
| **Caja** | Se empuja caminando contra ella (más lento). Tiene gravedad, pisa botones, sirve de escalón, bloquea la luz y viaja por portales. |
| **Rayo de luz** | Sale de un emisor y avanza en línea recta. Lo bloquean muros, plataformas y cajas, pero no los personajes. |
| **Espejo** | Gira entre dos orientaciones (/ o \\) según sus interruptores y refleja el rayo 90°. |
| **Sensor** | Se activa mientras le llega luz y funciona como un interruptor más. |
| **Hielo** | Chispa acelera hasta 4,9 px por cuadro y Marea queda limitada a 2,2. Los dos resbalan al frenar. En el aire se conserva el impulso, así que el hielo sirve de pista para saltos largos. |
| **Congelar agua** | Una zona de agua se vuelve hielo transitable mientras su interruptor (normalmente un sensor de luz) esté activo. Al apagarse se derrite al instante, con quien esté encima. |
| **Portal** | Lleva a un personaje o caja al portal pareja. No se reactiva hasta que sales de él. Si la salida está ocupada, no teletransporta. |
| **Ventilador** | Empuja hacia arriba dentro de su columna de aire. Puede estar siempre encendido, depender de interruptores o funcionar por ciclos (encendido / apagado). |

### Física (60 cuadros por segundo, celdas de 30 px, mapa de 32 × 22 celdas)

| Parámetro | Valor |
|---|---|
| Gravedad | 0,55 px/cuadro² |
| Velocidad de salto | 9,6 px/cuadro → altura ≈ 84 px (2,8 celdas): se sube a escalones de 2 celdas, no de 3 |
| Velocidad máxima | 3,3 px/cuadro (salto horizontal ≈ 3,8 celdas en plano) |
| Tamaño de personaje | 22 × 34 px · caja 28 × 28 px |
| Charco que solo se cruza saltando | ≤ 2 celdas de ancho. Un charco de 4 o más celdas bloquea al elemento contrario. |
| Escalón automático | hasta 10 px (para salir de un charco) |
| Ventilador | −1,15 px/cuadro² (neto ≈ −0,6), velocidad de subida máxima 6 |

---

## 2. Lógica de cada nivel

Las 16 soluciones se verificaron con un bot que juega sobre el mismo motor del juego: **todos los niveles se completan con el 100 % de las gemas**.

### Templo del Bosque: charcos, botones, palancas, cajas

1. **Primeros pasos**: tutorial. Abajo hay tres charcos de 2 celdas para aprender quién cruza cuál. Arriba, dos charcos de 4 celdas solo los cruza su elemento; el otro personaje sube por un bloque a una plataforma superior.
2. **El ascensor**: el ascensor está arriba y baja mientras alguien pisa un botón. Uno pisa el botón de abajo mientras el otro sube. Luego el de arriba pisa su botón para que el ascensor baje a buscar al compañero.
3. **Palancas**: la primera palanca abre una compuerta. El ascensor obedece a dos palancas en XOR (una abajo y otra arriba), así que cualquiera de las dos lo mueve y pueden turnarse para subir.
4. **La caja**: se empuja la primera caja sobre el botón para dejar la compuerta abierta. La segunda caja sirve de escalón para alcanzar una repisa de 3 celdas de alto.

### Templo de la Luz: rayos, espejos y sensores

5. **El primer rayo**: dos espejos en serie. La palanca del primero está detrás de un lago de lava (solo Chispa llega) y la del segundo detrás de un lago de agua (solo Marea llega). Con los dos espejos girados, la luz toca el sensor y se abre la compuerta.
6. **Sostén el rayo**: el espejo gira solo mientras se pisa un botón. Uno lo sostiene, el otro cruza y empuja una caja sobre un segundo botón conectado al mismo espejo, y así ya nadie tiene que quedarse.
7. **Caja de sombra**: sensor **invertido**: mientras le llega luz, la compuerta sigue cerrada. Hay que subir por las repisas y tirar la caja al haz para cortar la luz.
8. **Laberinto de espejos**: dos palancas en lados opuestos guían el rayo hasta un sensor junto a las puertas. Para subir se usa un ascensor de botones en relevo (como en el nivel 2).

### Templo de Hielo y Cristal: hielo, congelar agua, portales

9. **Pista de hielo**: un foso de ácido de 5 celdas. Solo Chispa, corriendo sobre la pista de hielo, salta lo suficiente. Del otro lado acciona la palanca que levanta un puente para Marea. Arriba hay hielo junto a charcos, así que hay que frenar a tiempo.
10. **Lago congelado**: Marea nada hasta una palanca que dirige la luz a un sensor y congela el lago para Chispa. Arriba, Marea sostiene un botón que congela el segundo lago y, cuando Chispa ya cruzó, lo suelta para que se derrita y ella pueda nadar.
11. **Portales**: cada uno empieza del lado donde está la puerta del otro. Marea abre la compuerta de Chispa con un botón y él cruza por el portal violeta. Luego Chispa abre la compuerta de Marea y ella cruza por el portal turquesa.
12. **Cristal y caja**: hay un botón en una cámara sellada a la que solo se llega por portal. Primero los dos entran a recoger las gemas de la cámara. Después se empuja la caja al portal: cae sobre el botón y abre la salida. Si se envía la caja antes, las gemas de la cámara quedan perdidas.

### Templo del Viento y los Elementos: ventiladores y todo combinado

13. **Corrientes de aire**: dos ventiladores siempre encendidos llevan a pisos superiores, con charcos y gemas en cada piso.
14. **Viento a turnos**: el primer ventilador funciona con un botón o una palanca. Uno sostiene el botón, el otro sube y acciona la palanca para dejarlo encendido. El segundo ventilador sopla por ciclos de 2,5 s, así que hay que esperar el momento.
15. **Templo de los elementos**: las dos palancas guían la luz a un sensor que enciende el ventilador central. Arriba, sobre hielo, una caja sobre el botón abre la compuerta de las puertas.
16. **La gran prueba**: los dos empiezan en salas separadas. Chispa entra por el portal a una cámara sellada para tomar una gema y luego envía la caja por el portal para abrir la salida. Marea gira el espejo con su palanca para encender el ventilador de Chispa. Chispa sube y sostiene el botón del ascensor de Marea. Al final cruzan juntos la compuerta.

---

## 3. Estructura del código

```
index.html            página, menús y mandos táctiles
css/style.css         estilos (se adapta a cualquier pantalla)
js/engine.js          motor: física, colisiones, interruptores, luz, portales, ventiladores (sin DOM)
js/levels.js          los 16 niveles, construidos con un "pincel" de celdas
js/render.js          dibujado en canvas (todo vectorial, sin imágenes)
js/audio.js           efectos de sonido sintetizados (WebAudio)
js/main.js            pantallas, entrada de teclado/táctil, guardado y bucle principal
```

**Para agregar un nivel**, copia un bloque `LEVELS.push(lvl({...}, b => {...}))` en `js/levels.js`. Por ejemplo: `b.fill(c1, r1, c2, r2, '#')` crea muros, `'L' 'W' 'G' 'I'` crean lava, agua, ácido y hielo, y `b.e({ type: 'button', id: 'b1', x, y })` agrega elementos.

Atajo de prueba: `?nivel=N` en la URL abre directamente el nivel N.

---

## 4. Juego en línea (tiempo real)

- **Arquitectura:** cada navegador ejecuta el mismo motor determinista. Por la red solo viajan las teclas (3 bits por cuadro), no las posiciones. El servidor (un Durable Object por sala) solo reenvía mensajes entre los dos jugadores.
- **Rollback:** tu personaje responde al instante (con 2 cuadros de margen, 33 ms). La entrada de tu compañero se predice y, cuando llega la real, el juego re-simula los cuadros necesarios. Así se juega fluido incluso con 150 ms de latencia.
- **Ahorro de red:** solo se envía un mensaje cuando cambia una tecla, más un latido cada 4 cuadros (unos 15–20 mensajes por segundo por jugador). Los ping los responde Cloudflare sin despertar a la sala.
- **Sincronía de reloj:** si una computadora va adelantada, cede un cuadro de vez en cuando hasta igualarse.
- **Autoverificación:** cada 2 s los dos comparan una huella del estado. Si alguna vez difieren, Chispa envía su estado y Marea se re-sincroniza sola.
- **Reinicios y muertes** ocurren dentro de la simulación, en el mismo cuadro exacto para los dos.
- **Probado:** dos navegadores con 150 ms de latencia simulada terminaron con estado idéntico, sin pausas ni desincronización.
