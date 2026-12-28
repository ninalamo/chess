const https = require('https');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'https://pokeapi.co/api/v2/pokemon';
const SPRITES_DIR = path.join(__dirname, 'sprites', 'pokemon');

function downloadSprite(id) {
  return new Promise((resolve, reject) => {
    // Fetch Pokémon data
    https.get(`${BASE_URL}/${id}`, (resp) => {
      let data = '';
      resp.on('data', (chunk) => data += chunk);
      resp.on('end', () => {
        try {
          const pokemon = JSON.parse(data);
          const spriteUrl = pokemon.sprites.front_default;
          if (!spriteUrl) return resolve();

          // Download the sprite
          const filePath = path.join(SPRITES_DIR, `${id}.png`);
          const file = fs.createWriteStream(filePath);

          https.get(spriteUrl, (spriteResp) => {
            spriteResp.pipe(file);
            file.on('finish', () => {
              file.close();
              console.log(`Downloaded: ${id} (${pokemon.name})`);
              resolve();
            });
          }).on('error', (err) => {
            fs.unlink(filePath, () => reject(err));
          });
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

async function main() {
  // Ensure directory exists
  const fs = require('fs');
  const dir = path.join(process.cwd(), 'sprites');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const spriteDir = path.join(dir, 'pokemon');
  if (!fs.existsSync(spriteDir)) fs.mkdirSync(spriteDir, { recursive: true });

  console.log('Downloading 151 Kanto Pokémon sprites...');

  for (let id = 1; id <= 151; id++) {
    await downloadSprite(id).catch(err => {
      console.error(`Failed: ${id}: ${err.message}`);
    });
  }

  console.log('\nDone! All sprites saved to ./sprites/pokemon/');
}

main();