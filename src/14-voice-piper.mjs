/* Jembatan ke mesin Piper (modul ES).
   Dimuat oleh src/13-voice.js hanya di peramban yang punya OPFS, jadi jsdom dan
   peramban tua tidak pernah menyentuh WebAssembly. Modul ini tidak menyentuh
   DOM; semua keadaan dilaporkan balik lewat NaturalVoice.attach(). */

import { TtsSession, download, remove, stored } from '../vendor/piper/piper-tts-web.js';

const VOICE = 'id_ID-news_tts-medium';
let session = null;

function bridge() {
  if (!window.NaturalVoice) return;
  window.NaturalVoice.attach({
    id: VOICE,
    async cached() {
      try {
        return (await stored()).includes(VOICE);
      } catch (e) {
        return false;
      }
    },
    async download(progress) {
      await download(VOICE, progress);
    },
    async create(progress) {
      if (!session) session = await TtsSession.create({ voiceId: VOICE, progress });
      return session;
    },
    async remove() {
      session = null;
      try {
        await remove(VOICE);
      } catch (e) {
        /* berkas sudah tidak ada — tidak apa-apa */
      }
    }
  });
}

bridge();
