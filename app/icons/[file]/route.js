import { ImageResponse } from 'next/og';

// App icons rendered once at build time: the "666" mark on the brand orange.
const ICONS = {
  'icon-192.png': { size: 192, inset: 0, radius: 42 },
  'icon-512.png': { size: 512, inset: 0, radius: 112 },
  'maskable-512.png': { size: 512, inset: 0, radius: 0, safe: true },
  'apple-touch-icon.png': { size: 180, inset: 0, radius: 0 },
};

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(ICONS).map((file) => ({ file }));
}

export async function GET(_req, { params }) {
  const { file } = await params;
  const icon = ICONS[file];
  if (!icon) return new Response('Not found', { status: 404 });
  const { size, radius, safe } = icon;
  // Maskable icons keep the mark inside the central 80% safe zone.
  const text = Math.round(size * (safe ? 0.3 : 0.36));
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: radius ? 'transparent' : '#ff3030' }}>
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: radius,
            background: 'linear-gradient(135deg, #ff5a1f 0%, #ff3030 100%)',
            color: '#ffffff',
            fontSize: text,
            fontWeight: 700,
            letterSpacing: -text * 0.02,
            // The bundled font has one weight; a matching stroke gives the mark its heavy look.
            WebkitTextStroke: `${Math.max(2, Math.round(text * 0.07))}px #ffffff`,
          }}
        >
          666
        </div>
      </div>
    ),
    { width: size, height: size, headers: { 'Cache-Control': 'public, max-age=86400' } }
  );
}
