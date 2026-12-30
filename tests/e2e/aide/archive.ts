import { crc32 } from "node:zlib";

/** Un petit .docx sans compression, écrit ici : les modules du serveur ne se chargent pas dans Playwright. */
export function archive(fichiers: Record<string, string>): Buffer {
  const corps: Buffer[] = [];
  const table: Buffer[] = [];
  let place = 0;
  for (const [nom, texte] of Object.entries(fichiers)) {
    const [n, d] = [Buffer.from(nom), Buffer.from(texte)];
    const commun = Buffer.alloc(26);
    commun.writeUInt16LE(20, 0);
    commun.writeUInt32LE(crc32(d), 10);
    commun.writeUInt32LE(d.length, 14);
    commun.writeUInt32LE(d.length, 18);
    commun.writeUInt16LE(n.length, 22);
    const local = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), commun, n, d]);
    const suite = Buffer.alloc(14);
    suite.writeUInt32LE(place, 10);
    table.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\x00", "latin1"), commun, suite, n]));
    corps.push(local);
    place += local.length;
  }
  const t = Buffer.concat(table);
  const fin = Buffer.alloc(18);
  fin.writeUInt16LE(table.length, 4);
  fin.writeUInt16LE(table.length, 6);
  fin.writeUInt32LE(t.length, 8);
  fin.writeUInt32LE(place, 12);
  return Buffer.concat([...corps, t, Buffer.from("PK\x05\x06", "latin1"), fin]);
}
