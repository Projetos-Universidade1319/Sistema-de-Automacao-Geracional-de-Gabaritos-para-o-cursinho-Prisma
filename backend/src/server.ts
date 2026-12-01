import 'dotenv/config';
import { ZodError } from 'zod';
import { createApp } from './app.js';
import { criarAdministradorInicial } from './services/usuarios.js';

const port = Number(process.env.PORT ?? 3333);
createApp().listen(port, () => console.log(`API em http://localhost:${port}`));

// Primeiro acesso: cria o administrador de ADMIN_EMAIL/ADMIN_SENHA se ainda não houver usuários.
criarAdministradorInicial().then((u) => {
  if (u) console.log(`Administrador inicial criado: ${u.email}. Troque a senha em "Minha conta".`);
}).catch((e) => {
  if (e instanceof ZodError) console.error(`ADMIN_EMAIL/ADMIN_SENHA inválidos: ${e.issues[0].message}`);
  else console.error('Não foi possível verificar o administrador inicial (rode "npm run migrate"):', e.message);
});
