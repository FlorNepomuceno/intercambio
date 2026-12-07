# Intercambio navideño (amigo secreto)

Sitio estático (GitHub Pages) + base de datos en Supabase. Sin cuentas: cada familiar escribe su nombre y recibe un **link personal** (se guarda en su navegador; también puede copiarlo para entrar desde otro dispositivo).

## 1. Supabase
1. Crea un proyecto en https://supabase.com (plan gratis).
2. Abre `supabase/schema.sql`, **cambia `CAMBIA-ESTA-CLAVE`** por tu clave de organizador y pégalo en *SQL Editor > New query > Run*.
3. En *Project Settings > API* copia la **Project URL** y la **anon / publishable key**.

## 2. Configuración
Edita `config.js` con esos dos valores. La anon key es pública por diseño; la seguridad está en `schema.sql` (RLS activado y sin acceso directo a las tablas, solo funciones RPC).

## 3. GitHub Pages
```
git init
git add .
git commit -m "Intercambio navideño"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/intercambio.git
git push -u origin main
```
En el repo: *Settings > Pages > Deploy from a branch > main / (root)*. El link queda en `https://TU-USUARIO.github.io/intercambio/`.

## 4. Uso
1. Abre el link, pulsa **Soy el organizador** (al final de la página) y escribe tu clave.
2. En *Organizador* define fecha, tope y **cuántas personas participan**; copia el link y mándalo por WhatsApp.
3. Al llegar al número, el registro se cierra y cada quien saca su papelito en *Mi amigo secreto*.

## Privacidad
- Los resultados solo los devuelve la base de datos a quien sacó el papelito; la página no los muestra a nadie más.
- Como dueño del proyecto en Supabase puedes ver la tabla `assignments`. No la abras si quieres sorpresa.
- Cualquiera con el link puede registrarse mientras el registro esté abierto; por eso conviene fijar el número de participantes.
