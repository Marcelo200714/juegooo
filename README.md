# 🔥 Chispa y Marea: Los Templos Elementales 💧

Juego cooperativo de plataformas y puzles para **2 jugadores**, en la misma computadora o **en línea, en tiempo real**.
Chispa, la última brasa de la Forja Eterna, y Marea, la gota más antigua de la Fuente Primigenia, deben recorrer
cuatro templos, recuperar las gemas del Corazón Elemental y **llegar juntos hasta el final**.

![Portada](docs/portada.png)

## Los cuatro templos (16 niveles)

| Bosque | Luz |
|---|---|
| ![Templo del Bosque](docs/bosque.png) | ![Templo de la Luz](docs/luz.png) |
| Charcos de lava, agua y ácido, botones, palancas, ascensores y cajas | Rayos de luz, espejos que giran, sensores y sombras |
| **Hielo y Cristal** | **Viento y Elementos** |
| ![Templo de Hielo y Cristal](docs/hielo.png) | ![Templo del Viento](docs/viento.png) |
| Hielo resbaladizo, lagos que la luz congela y portales | Ventiladores y la Gran Prueba, que combina todo |

## Cómo se juega

| | Chispa 🔥 | Marea 💧 |
|---|---|---|
| Moverse | ← → | A D |
| Saltar | ↑ | W |
| Cruza sin daño | lava | agua |
| Recoge | gemas rojas | gemas azules |

El **ácido verde** destruye a los dos. Cada uno debe llegar a su puerta y el nivel termina cuando los dos están en ella al mismo tiempo.
**Rango:** A = todas las gemas y por debajo del tiempo objetivo · B = una de las dos condiciones · C = ninguna.

### En línea
1. **Jugar en línea → Crear una sala** y elige tu personaje.
2. Comparte el **código** o el **enlace de invitación**.
3. Elijan el nivel y pulsen **¡Estoy listo!**

En línea cada uno controla su personaje con las flechas **o** WASD; en el celular aparece un mando táctil.

## Tecnología

- **HTML5 Canvas + JavaScript puro**, sin librerías ni imágenes: todo el arte es procedural.
- **Gráficos:** escenario propio por templo, iluminación dinámica calculada a media resolución, partículas ambientales y calidad automática para equipos lentos.
- **Netcode con rollback:** los dos navegadores simulan el mismo juego determinista y solo se envían las teclas. Tu personaje responde al instante y el del compañero se predice y corrige. Probado con 150 ms de latencia sin desincronización.
- **Servidor:** un Cloudflare Worker que sirve el juego, más un **Durable Object** por sala (WebSockets con hibernación).

```
index.html          menús y pantallas
css/style.css       estilos
js/engine.js        motor determinista: física, interruptores, luz, portales, ventiladores
js/levels.js        los 16 niveles y la historia
js/render.js        gráficos
js/net.js           juego en línea (rollback)
js/main.js          interfaz, entrada y bucle principal
js/audio.js         sonidos sintetizados
src/worker.js       servidor de salas (Cloudflare)
wrangler.jsonc      configuración de despliegue
```

## Desarrollo

```bash
npx wrangler dev      # http://localhost:8787 (incluye las salas en línea)
npx wrangler deploy   # publica en Cloudflare
```

La lógica de cada nivel y de cada mecánica está documentada en [MECANICAS.md](MECANICAS.md).
