# Despliegue seguro de Gemini

La aplicación ya no contiene una clave Gemini en el frontend. Las llamadas pasan por `/api/gemini`.

## Despliegue recomendado

1. Importar este repositorio en Vercel.
2. En **Project Settings → Environment Variables**, crear:
   - `GEMINI_API_KEY`: clave de Gemini.
   - `ALLOWED_ORIGINS`: opcional. Si se mantiene GitHub Pages como frontend, usar `https://fabiana-mosqueda.github.io`. Si el frontend se sirve desde el mismo proyecto Vercel, puede omitirse.
3. Redeploy.
4. Abrir la aplicación desde la URL de Vercel. El endpoint `/api/gemini` es relativo y no expone la clave.

## Importante

- No poner `GEMINI_API_KEY` en ningún archivo del repositorio.
- No volver a pegar la clave en el navegador.
- Si una clave anterior estuvo expuesta públicamente, revocarla y generar una nueva.
- GitHub Pages es hosting estático: no puede ejecutar `api/gemini.js`. Por eso la versión con IA debe servirse desde Vercel (o desde otro backend equivalente).

Google recomienda mantener las claves en variables de entorno/gestión de secretos y usar un backend proxy para aplicaciones web de producción.
