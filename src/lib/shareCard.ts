import { BRAND_LOGO_URL, BRAND_NAME, CATEGORY_LABELS, toBengaliNumber, VERIFICATION_LABELS } from './constants';
import type { NewsStory } from '../types/news';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export async function generateShareCardDataUrl(story: NewsStory): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unsupported');

  // Editorial warm paper background
  ctx.fillStyle = '#FBF9F5';
  ctx.fillRect(0, 0, 1080, 1080);

  // Subtle top crimson rule
  ctx.fillStyle = '#9A3412';
  ctx.fillRect(0, 0, 1080, 14);

  // Outer editorial frame
  ctx.strokeStyle = '#D6CEBE';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 56, 984, 968);

  // Masthead: official Ayna logo (graceful fallback to text)
  const logoImg = await loadImage(BRAND_LOGO_URL);
  if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
    const targetHeight = 96;
    const targetWidth = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * targetHeight);
    ctx.drawImage(logoImg, 88, 76, targetWidth, targetHeight);
  } else {
    ctx.fillStyle = '#1C1917';
    ctx.font = 'bold 54px "Tiro Bangla", Georgia, serif';
    ctx.fillText(BRAND_NAME, 92, 148);
  }

  const dateText = new Date(story.publishedAt || Date.now()).toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  ctx.fillStyle = '#57534E';
  ctx.font = '500 24px "Hind Siliguri", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(dateText, 988, 142);
  ctx.textAlign = 'left';

  // Hairline divider
  ctx.strokeStyle = '#D6CEBE';
  ctx.beginPath();
  ctx.moveTo(92, 184);
  ctx.lineTo(988, 184);
  ctx.stroke();

  // Category & verification metadata line
  const verInfo = VERIFICATION_LABELS[story.verificationStatus];
  const meta = `${CATEGORY_LABELS[story.category]}  ·  ${toBengaliNumber(story.sourceCount)}টি সোর্স  ·  ${verInfo.label}`;
  ctx.fillStyle = story.verificationStatus === 'verified_multi' ? '#065F46' : '#9A3412';
  ctx.font = '600 26px "Hind Siliguri", sans-serif';
  ctx.fillText(meta, 92, 250);

  // Headline
  ctx.fillStyle = '#1C1917';
  ctx.font = 'bold 56px "Tiro Bangla", Georgia, serif';
  const headlineLines = wrapCanvasText(ctx, story.title, 896, 4);
  let y = 345;
  for (const line of headlineLines) {
    ctx.fillText(line, 92, y);
    y += 78;
  }

  // Divider before summary
  y += 24;
  ctx.strokeStyle = '#E7E2D8';
  ctx.beginPath();
  ctx.moveTo(92, y);
  ctx.lineTo(988, y);
  ctx.stroke();
  y += 56;

  // 3-line summary bullets
  ctx.fillStyle = '#292524';
  ctx.font = '400 30px "Hind Siliguri", sans-serif';
  for (const bullet of story.summaryLines.slice(0, 3)) {
    const bLines = wrapCanvasText(ctx, `• ${bullet}`, 880, 2);
    for (const bl of bLines) {
      if (y > 830) break;
      ctx.fillText(bl, 92, y);
      y += 44;
    }
    y += 12;
  }

  // Footer source strip
  ctx.fillStyle = '#F2EFE9';
  ctx.fillRect(49, 888, 982, 135);
  ctx.strokeStyle = '#D6CEBE';
  ctx.beginPath();
  ctx.moveTo(49, 888);
  ctx.lineTo(1031, 888);
  ctx.stroke();

  const sourceNames = story.sources
    .slice(0, 4)
    .map((s) => s.name)
    .join(' · ');
  ctx.fillStyle = '#57534E';
  ctx.font = '500 22px "Hind Siliguri", sans-serif';
  ctx.fillText('তথ্যসূত্রসমূহ:', 92, 940);

  ctx.fillStyle = '#1C1917';
  ctx.font = '600 26px "Hind Siliguri", sans-serif';
  const sLines = wrapCanvasText(ctx, sourceNames, 896, 1);
  ctx.fillText(sLines[0] || '', 92, 986);

  return canvas.toDataURL('image/png');
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
