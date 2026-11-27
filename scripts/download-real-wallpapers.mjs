import fs from 'node:fs';
import path from 'node:path';

const REAL_SPACE_PHOTOS = [
  {
    theme: 'galaxy-night',
    description: 'NASA Earth curvature at night with electric blue atmospheric glow from orbit',
    // NASA / Space ISS photograph of Earth at night with blue atmospheric limb and stars
    url: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1920&q=90&auto=format&fit=crop',
  },
  {
    theme: 'aurora-dream',
    description: 'Real long-exposure Northern Lights (Aurora Borealis) over mountain landscape',
    // Vincentiu Solomon - Aurora Borealis ribbons over mountains
    url: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?w=1920&q=90&auto=format&fit=crop',
  },
  {
    theme: 'nebula-pro',
    description: 'Official NASA Hubble Space Telescope photograph of the Cosmic Carina Nebula',
    // NASA Hubble Carina Nebula - majestic cosmic dust pillars, vibrant pink, cyan, deep space
    url: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?w=1920&q=90&auto=format&fit=crop',
  },
  {
    theme: 'starlight-minimal',
    description: 'Real astrophotography of gentle purple twilight starlight and soft clouds',
    // Ethereal starlight sky with soft purple clouds
    url: 'https://images.unsplash.com/photo-1502134249126-9f3755a50d78?w=1920&q=90&auto=format&fit=crop',
  },
  {
    theme: 'purple-horizon',
    description: 'Real Milky Way core arching across purple twilight horizon',
    // Real astrophotography of galaxy core over mountain silhouette
    url: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?w=1920&q=90&auto=format&fit=crop',
  },
  {
    theme: 'cosmic-slate',
    description: 'Real astronomical photograph of Andromeda Spiral Galaxy core',
    // Andromeda galaxy core in deep slate navy cosmos
    url: 'https://images.unsplash.com/photo-1504333638930-c8787321eee0?w=1920&q=90&auto=format&fit=crop',
  },
];

async function download(url) {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)',
    },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: HTTP ${res.status} ${res.statusText}`);
  }
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function main() {
  const publicDir = path.resolve('public', 'backgrounds');
  const distDir = path.resolve('dist', 'backgrounds');

  fs.mkdirSync(publicDir, { recursive: true });
  fs.mkdirSync(distDir, { recursive: true });

  console.log('Downloading 6 authentic, real astrophotography photographs...\n');

  for (const item of REAL_SPACE_PHOTOS) {
    console.log(`[${item.theme}] Fetching: ${item.description}...`);
    const buffer = await download(item.url);

    // Save as both .jpg and .png for backwards compatibility
    const jpgPathPublic = path.join(publicDir, `${item.theme}.jpg`);
    const pngPathPublic = path.join(publicDir, `${item.theme}.png`);
    const jpgPathDist = path.join(distDir, `${item.theme}.jpg`);
    const pngPathDist = path.join(distDir, `${item.theme}.png`);

    fs.writeFileSync(jpgPathPublic, buffer);
    fs.writeFileSync(pngPathPublic, buffer);
    fs.writeFileSync(jpgPathDist, buffer);
    fs.writeFileSync(pngPathDist, buffer);

    console.log(`  ✓ Saved ${item.theme} (${(buffer.length / 1024).toFixed(1)} KB)\n`);
  }

  console.log('Successfully installed real astrophotography wallpapers for all 6 themes!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
