# Chispa y Marea: cómo publicarlo en Cloudflare

Es un sitio 100 % estático: no necesita servidor, base de datos ni compilación.

## Opción A: arrastrar y soltar (la más fácil)

1. Entra a **dash.cloudflare.com** → **Workers & Pages** → **Create** → pestaña **Pages** → **Upload assets** (Direct Upload).
2. Ponle un nombre al proyecto, por ejemplo `chispa-y-marea`.
3. Arrastra el archivo **`chispa-y-marea.zip`** (o la carpeta descomprimida) y pulsa **Deploy site**.
4. En unos segundos queda en línea en `https://chispa-y-marea.pages.dev`.

Para actualizarlo, en el mismo proyecto usa **Create deployment** y vuelve a subir el zip.

## Opción B: con la terminal (Wrangler)

```bash
npx wrangler pages deploy ./chispa-y-marea --project-name chispa-y-marea
```

(Wrangler necesita la carpeta descomprimida, no el zip.)

## Probarlo en tu computadora

Basta con abrir `index.html` en el navegador, o levantar un servidor local:

```bash
python3 -m http.server 8000   # y abre http://localhost:8000
```

## Contenido

- `index.html`, `css/`, `js/`: el juego.
- `_headers`: cabeceras de caché y seguridad que Cloudflare Pages aplica automáticamente.
- `manifest.webmanifest`, `icon.svg`: permiten "Añadir a pantalla de inicio" en el celular.
- `MECANICAS.md`: análisis de las mecánicas y la lógica de cada nivel.
