import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
try {
  const tables = await p.$queryRawUnsafe('SHOW TABLES');
  console.log(tables.map(t => Object.values(t)[0]).join('\n'));
} catch(e) {
  console.error(e.message);
} finally {
  await p.$disconnect();
}
