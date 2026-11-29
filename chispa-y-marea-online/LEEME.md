# Chispa y Marea: publicación en Cloudflare (con salas en línea)

El proyecto es un **Worker** de Cloudflare que:
- sirve los archivos del juego (carpeta raíz: `index.html`, `css/`, `js/`…), y
- crea **salas en tiempo real** con Durable Objects (`src/worker.js`), una por partida.

## Publicar desde GitHub (Workers Builds)

1. Sube **todo** el contenido de este paquete a la raíz del repositorio, sobrescribiendo lo anterior.
   Debe quedar: `wrangler.jsonc`, `.assetsignore`, `_headers`, `index.html`, `icon.svg`,
   `manifest.webmanifest`, las carpetas `css/`, `js/` y `src/`.
2. En Cloudflare (Workers & Pages → tu proyecto): Build command vacío, Deploy command `npx wrangler deploy`.
3. Cada vez que subes cambios a GitHub, Cloudflare publica solo.

> El `"name"` de `wrangler.jsonc` debe ser igual al nombre del proyecto en Cloudflare (aquí: `juegooo`).
> Los Durable Objects con SQLite funcionan en el plan gratuito.

## Cómo se juega en línea

1. **Jugar en línea → Crear una sala** (eliges Chispa o Marea).
2. Pasa el **código** o el **enlace de invitación** a tu compañero; él entra con **Unirse** o abriendo el enlace.
3. Cualquiera elige el nivel; cuando los dos pulsan **¡Estoy listo!**, empieza la partida.
4. Cada uno controla su personaje con flechas **o** WASD (o el mando táctil en el celular).

## Caché

`_headers` pide al navegador revalidar siempre (`no-cache`) y los scripts llevan versión (`?v=2`),
así cada actualización se ve al recargar. Si alguna vez ves algo viejo: **Ctrl + F5**.

## Probar en tu computadora

```bash
npx wrangler dev        # abre http://localhost:8787 (incluye las salas)
```
